#version 450
layout(binding = 0, std140) uniform CameraUBO {
    mat4 world;
    mat4 view;
    mat4 proj;
    vec4 lightDir_pad;
    vec4 lightColor_pad;
    vec4 ambientColor_pad;
    vec4 cameraPos_pad;
    vec4 depthFade_pad;
    vec4 cameraRight_pad;
    vec4 cameraUp_pad;
    vec4 skyFog_pad;    // xyz = skyColor, w = fogDensity
    vec4 fogWater_pad;  // xyz = fogColor,  w = underwater
} cam;
layout(binding = 1) uniform sampler2DArray texArray;

layout(location=0) in vec3 vWorldPos;
layout(location=1) in vec3 vNormal;
layout(location=2) in vec3 vColor;
layout(location=3) in vec2 vUV;
layout(location=4) in float vTexLayer;
layout(location=5) in float vShade;
layout(location=6) in float vLight;

layout(location=0) out vec4 outColor;

// 水面颜色（与 WATER 方块顶点色一致，用于区分水面与树叶）
const vec3 WATER_COL = vec3(59.0, 124.0, 191.0) / 255.0;

void main() {
    vec3 baseColor;
    if (vTexLayer >= 0.0) {
        baseColor = texture(texArray, vec3(vUV, vTexLayer)).rgb;
    } else {
        baseColor = vColor;
    }
    // 体素光照曲线 + 面方向明暗
    float lightCurve = vLight * vLight * 0.9 + 0.1;
    baseColor *= vShade * lightCurve;

    vec3 N = normalize(vNormal);
    vec3 L = normalize(-cam.lightDir_pad.xyz);
    float ndotl = max(dot(N, L), 0.0);
    float halfLambert = ndotl * 0.5 + 0.5;
    vec3 ambient = cam.ambientColor_pad.xyz;
    vec3 diffuse = cam.lightColor_pad.xyz * halfLambert;

    vec3 lit = baseColor * (ambient + diffuse);

    // 水下整体偏蓝
    if (cam.fogWater_pad.w > 0.5) {
        lit = mix(lit, vec3(0.08, 0.25, 0.42), 0.55);
    }

    // 距离雾（mod 可调）
    float dist = length(vWorldPos - cam.cameraPos_pad.xyz);
    float fog = clamp((dist - 200.0) / 600.0, 0.0, 1.0) * cam.skyFog_pad.w;
    lit = mix(lit, cam.fogWater_pad.xyz, fog);

    // 水面特效：露天水面（无纹理、朝上、满光照、顶点色是水蓝）
    bool isWater = (vTexLayer < 0.0) && (abs(vNormal.y) > 0.5) &&
                   (abs(vColor.r - WATER_COL.r) < 0.08) &&
                   (abs(vColor.g - WATER_COL.g) < 0.08) &&
                   (abs(vColor.b - WATER_COL.b) < 0.08);
    if (isWater) {
        float t = cam.cameraPos_pad.x * 0.8 + cam.cameraPos_pad.z * 0.6;
        vec3 n = normalize(vNormal
            + vec3(0.06 * sin(vWorldPos.x * 2.1 + t * 1.7),
                   0.0,
                   0.06 * sin(vWorldPos.z * 2.3 + t * 1.3)));
        vec3 V = normalize(cam.cameraPos_pad.xyz - vWorldPos);
        float fres = pow(1.0 - max(dot(n, V), 0.0), 3.0);
        vec3 waterCol = vec3(0.18, 0.45, 0.75);
        vec3 reflCol  = vec3(0.75, 0.83, 0.92);
        vec3 wc = mix(waterCol, reflCol, clamp(fres * 1.6, 0.0, 1.0));
        float glint = pow(max(dot(reflect(-L, n), V), 0.0), 120.0);
        wc += vec3(1.0) * glint * 1.2;
        if (vNormal.y < 0.0) wc = vec3(0.10, 0.26, 0.42);
        lit = mix(lit, wc, 0.85);
        outColor = vec4(lit, 0.7);
        return;
    }
    outColor = vec4(lit, 1.0);
}
