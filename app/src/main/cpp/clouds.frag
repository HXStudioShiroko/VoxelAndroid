#version 450
// 体积云 + 天空（安卓 Vulkan 版）：全屏 raymarch，几何之后叠加
layout(location = 0) in vec2 vUV;
layout(location = 0) out vec4 outColor;

layout(set = 0, binding = 0) uniform CloudUBO {
    vec4 camPos;      // xyz
    vec4 camRight;    // xyz 已乘 tanHalfFovX
    vec4 camUp;       // xyz 已乘 tanHalfFovY
    vec4 camFwd;      // xyz 单位向量
    vec4 sunDir;      // xyz 指向太阳, w = 白昼程度 0..1
    vec4 params;      // x=时间 y=云量 z=云底 w=云顶
    vec4 nearFar;     // x=近裁 y=远裁
} u;

// ---------------- 噪声 ----------------
float hash13(vec3 p) {
    p = fract(p * 0.3183099 + 0.1);
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float vnoise(vec3 x) {
    vec3 i = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    float n000 = hash13(i + vec3(0, 0, 0));
    float n100 = hash13(i + vec3(1, 0, 0));
    float n010 = hash13(i + vec3(0, 1, 0));
    float n110 = hash13(i + vec3(1, 1, 0));
    float n001 = hash13(i + vec3(0, 0, 1));
    float n101 = hash13(i + vec3(1, 0, 1));
    float n011 = hash13(i + vec3(0, 1, 1));
    float n111 = hash13(i + vec3(1, 1, 1));
    return mix(mix(mix(n000, n100, f.x), mix(n010, n110, f.x), f.y),
               mix(mix(n001, n101, f.x), mix(n011, n111, f.x), f.y), f.z);
}
float fbm(vec3 p) {
    float s = 0.0, a = 0.5;
    for (int i = 0; i < 2; i++) { s += a * vnoise(p); p *= 2.03; a *= 0.5; }   // 降精度：2 octave
    return s;
}

// ---------------- 天空渐变 + 夕阳晚霞 ----------------
vec3 skyColor(vec3 d, vec3 sun, float day) {
    float h = clamp(d.y, 0.0, 1.0);
    vec3 zenith  = mix(vec3(0.015, 0.025, 0.055), vec3(0.26, 0.44, 0.78), day);
    vec3 horizon = mix(vec3(0.045, 0.060, 0.100), vec3(0.66, 0.76, 0.88), day);
    vec3 col = mix(horizon, zenith, pow(h, 0.55));

    float lowSun = smoothstep(0.45, 0.0, abs(sun.y));   // 太阳越低霞光越强
    // 只在水平线以上加霞光：地平线以下不该有暖色（那里是地面）
    float above = smoothstep(-0.03, 0.12, d.y);

    // 地平线一圈的余晖（任何朝向都能看到）
    float ring = pow(1.0 - h, 3.0) * lowSun * above;
    col += vec3(0.62, 0.24, 0.08) * ring * 0.85;

    // 朝太阳方位再加一层（红只比绿高，避免血红）
    vec2 dxz = normalize(vec2(d.x, d.z) + vec2(1e-5));
    vec2 sxz = normalize(vec2(sun.x, sun.z) + vec2(1e-5));
    float azim = max(dot(dxz, sxz), 0.0);
    float band = pow(1.0 - h, 3.5) * pow(azim, 3.0) * lowSun * above;
    col += vec3(0.58, 0.23, 0.075) * band * 1.1;

    // 太阳附近的亮晕
    float glow = pow(max(dot(normalize(vec3(d.x, max(d.y, 0.0), d.z)),
                             normalize(vec3(sun.x, max(sun.y, 0.0), sun.z))), 0.0), 8.0);
    col += vec3(0.35, 0.22, 0.10) * glow * lowSun * 0.45;

    // ★ 太阳圆盘：清晰的实体轮廓（不糊），边缘只做 1px 级抗锯齿
    //   cos(2.6°) ≈ 0.9990  → 盘半径约 2.6°，比真实太阳大一点但看得清
    {
        float cosS = dot(d, sun);
        // 落山后淡出（留一点余晖过渡）
        float sunVis = clamp((sun.y + 0.03) * 14.0, 0.0, 1.0);
        float disc = smoothstep(0.99880, 0.99915, cosS);          // 实体盘
        // 低空偏橙、高空偏白
        vec3 discCol = mix(vec3(1.00, 0.48, 0.18), vec3(1.00, 0.97, 0.90),
                           clamp(sun.y * 4.0, 0.0, 1.0));
        col += discCol * disc * 7.0 * sunVis;

        // ★ 月亮：方向 = -sun，夜面才可见
        float cosM = dot(d, -sun);
        float moonVis = clamp((-sun.y + 0.02) * 14.0, 0.0, 1.0);
        float mdisc = smoothstep(0.99880, 0.99915, cosM);
        col += vec3(0.86, 0.89, 0.96) * mdisc * 2.2 * moonVis;
    }

    // 日落后整体压暗，霞光才显得出来
    col *= (0.45 + 0.55 * day);
    return col;
}

// ---------------- 云密度 ----------------
float cloudDensity(vec3 p,
                   float base, float top,
                   float t, float cov) {
    if (p.y < base || p.y >= top) return 0.0;

    vec3 q = p * 0.0022;
    q.xz += t * vec2(0.030, 0.018);

    // 每列自己的云顶：低频噪声决定这一列能长多高 → 顶部起伏、不连成一片
    float colT = fbm(vec3(q.x * 0.52, 7.3, q.z * 0.52));
    float colTop = base + (top - base) * (0.06 + 0.94 * pow(clamp(colT, 0.0, 1.0), 1.7));
    float hh = (p.y - base) / max(colTop - base, 1.0);
    if (hh <= 0.0 || hh >= 1.0) return 0.0;

    float cv = cov + (fbm(q * 0.45 + 71.0) - 0.5) * 0.14;
    // 过渡带放宽到 0.15：边界更柔和，不再像切出来的
    float d = smoothstep(1.0 - cv, 1.0 - cv + 0.15, fbm(q));

    // ★ 边缘侵蚀：只在等值面附近（edge 最大）用中频噪声把边界推出去/收回来，
    //   这样每个云团的轮廓都不一样，不会"一坨一坨很规整"
    {
        float edge = 4.0 * d * (1.0 - d);
        float det = fbm(q * 2.7 + 13.0) - 0.5;
        d = clamp(d + det * 0.40 * edge, 0.0, 1.0);
        float det2 = vnoise(q * 6.5 + 41.0) - 0.5;
        d = clamp(d + det2 * 0.22 * edge, 0.0, 1.0);
    }

    d *= smoothstep(0.0, 0.10, hh);
    d *= 1.0 - smoothstep(0.62, 1.0, hh);
    return clamp(d, 0.0, 1.0);
}

void main() {
    // ★ 本引擎的视口是负高度（上下翻转），所以 vUV.y=1 才是屏幕顶部
    vec3 dir = normalize(u.camFwd.xyz
                       + u.camRight.xyz * (vUV.x * 2.0 - 1.0)
                       + u.camUp.xyz * (vUV.y * 2.0 - 1.0));

    vec3 sun = normalize(u.sunDir.xyz);
    float day = u.sunDir.w;
    float base = u.params.z;
    float top = u.params.w;
    vec3 sky = skyColor(dir, sun, day);

    if (abs(dir.y) < 1e-4) dir.y = (dir.y >= 0.0) ? 1e-4 : -1e-4;

    // 与 [base, top] 这一层求交
    float ta = (base - u.camPos.y) / dir.y;
    float tb = (top - u.camPos.y) / dir.y;
    float t0 = max(min(ta, tb), 0.0);
    float t1 = max(ta, tb);

    // ★ 硬切会形成"以相机为球心的云壳"，所以要按入口距离渐隐
    const float T_MAX = 3900.0;
    float farFade = clamp(1.0 - (t0 - 2400.0) / 1400.0, 0.0, 1.0);
    farFade *= farFade;

    if (t1 <= t0 || t0 >= T_MAX || farFade <= 0.001) {
        gl_FragDepth = 0.9999;
        outColor = vec4(sky, 1.0);
        return;
    }
    t1 = min(t1, T_MAX);

    const int STEPS = 24;      // 降精度：24 步 + 满幅抖动
    float dt = (t1 - t0) / float(STEPS);
    float jitter = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
    float t = t0 + dt * jitter;
    float cov = u.params[1];

    float trans = 1.0;
    vec3 scat = vec3(0.0);
    float tHit = t1;

    for (int i = 0; i < STEPS; i++) {
        vec3 p = u.camPos.xyz + dir * t;
        float d = cloudDensity(p, base, top, u.params.x, cov);
        if (d > 0.01) {
            if (tHit == t1) tHit = t;

            // 朝太阳方向的简易自遮蔽（一次采样，配合步数减半）
            float shadow = cloudDensity(p + sun * 26.0, base, top, u.params.x, cov) * 1.6;
            float lit = exp(-shadow * 2.2);

            float hrel = clamp((p.y - base) / max(top - base, 1.0), 0.0, 1.0);
            vec3 ambDay = mix(vec3(0.42, 0.45, 0.55), vec3(0.86, 0.88, 0.95), hrel);
            // ★ 夜里云要跟着变暗，否则会亮白得像发光
            vec3 amb = mix(vec3(0.055, 0.065, 0.095), ambDay, day);

            vec3 sunCol = vec3(1.00, 0.97, 0.90) * day;
            vec3 s = amb * 0.75 + sunCol * lit * 0.85;

            float ext = d * dt * 0.055;
            scat += trans * s * ext;
            trans *= exp(-ext);
            if (trans < 0.02) break;
        }
        t += dt;
    }

    float alpha = clamp((1.0 - trans) * farFade, 0.0, 1.0);
    vec3 col = scat * farFade + sky * (1.0 - alpha);

    float zn = u.nearFar.x, zf = u.nearFar.y;
    float zView = max(tHit * dot(dir, u.camFwd.xyz), zn);
    float depth = (zf / (zf - zn)) * (1.0 - zn / zView);
    gl_FragDepth = (alpha > 0.02) ? clamp(depth, 0.0, 1.0) : 0.9999;
    outColor = vec4(col, 1.0);
}
