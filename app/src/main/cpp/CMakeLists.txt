cmake_minimum_required(VERSION 3.18)
project(voxel CXX C)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_C_STANDARD 11)

add_library(voxel SHARED
        voxel_android2.cpp
        android_app_glue/android_native_app_glue.c)

target_compile_definitions(voxel PRIVATE VK_USE_PLATFORM_ANDROID_KHR)

target_include_directories(voxel PRIVATE
        ${CMAKE_CURRENT_SOURCE_DIR}
        ${CMAKE_CURRENT_SOURCE_DIR}/android_app_glue)

find_library(log-lib log)
target_link_libraries(voxel
        android
        log
        vulkan
        z
        ${log-lib})
