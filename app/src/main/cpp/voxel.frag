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
} cam;
layout(binding = 1) uniform sampler2DArray texArray;
layout(location=0) in vec3 vWorldPos;
layout(location=1) in vec3 vNormal;
layout(location=2) in vec3 vColor;
layout(location=3) in vec2 vUV;
layout(location=4) in float vTexLayer;
layout(location=5) in float vShade;
layout(location=0) out vec4 outColor;
void main() {
    vec3 N = normalize(vNormal);
    vec3 L = normalize(-cam.lightDir_pad.xyz);
    float ndotl = max(dot(N, L), 0.0);
    float halfLambert = ndotl * 0.5 + 0.5;
    float t = clamp((vWorldPos.y - cam.depthFade_pad.x) / (cam.depthFade_pad.y - cam.depthFade_pad.x), 0.0, 1.0);
    float df = 0.30 + 0.70 * (t * t);
    vec3 ambient = cam.ambientColor_pad.xyz * df;
    vec3 diffuse = cam.lightColor_pad.xyz * halfLambert * df;
    vec3 baseColor;
    if (vTexLayer >= 0.0) {
        baseColor = texture(texArray, vec3(vUV, vTexLayer)).rgb * vShade;
    } else {
        baseColor = vColor * vShade;
    }
    vec3 lit = baseColor * (ambient + diffuse);
    float dist = length(vWorldPos - cam.cameraPos_pad.xyz);
    float fog = clamp((dist - 200.0) / 500.0, 0.0, 1.0);
    vec3 fogColor = vec3(0.55, 0.65, 0.80);
    lit = mix(lit, fogColor, fog);
    outColor = vec4(lit, 1.0);
}