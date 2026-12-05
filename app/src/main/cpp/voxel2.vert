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

layout(location=0) in vec3 inPos;
layout(location=1) in vec3 inNormal;
layout(location=2) in vec3 inColor;
layout(location=3) in vec2 inUV;
layout(location=4) in float inTexLayer;
layout(location=5) in float inShade;
layout(location=6) in float inLight;

layout(location=0) out vec3 vWorldPos;
layout(location=1) out vec3 vNormal;
layout(location=2) out vec3 vColor;
layout(location=3) out vec2 vUV;
layout(location=4) out float vTexLayer;
layout(location=5) out float vShade;
layout(location=6) out float vLight;

void main() {
    vec4 wp = cam.world * vec4(inPos, 1.0);
    gl_Position = cam.proj * cam.view * wp;
    vWorldPos = wp.xyz;
    vNormal = inNormal;
    vColor = inColor;
    vUV = inUV;
    vTexLayer = inTexLayer;
    vShade = inShade;
    vLight = inLight;
}
