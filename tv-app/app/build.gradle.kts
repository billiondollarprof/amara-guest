// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * app/build.gradle.kts: how the TV app is built, in two copies that can sit on
 * one TV: "trial" opens the testing address, "live" the real one (Gradle keeps
 * names that start with "test" for itself).
 *
 * Never: hold the signing key or its password. They come from the environment
 * (tv-app/README.md).
 */
plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

val keyFile: String? = System.getenv("TV_KEY_FILE")

android {
    namespace = "com.stellaxafe.amaraguest.tv"
    compileSdk = 36
    defaultConfig {
        applicationId = "com.stellaxafe.amaraguest.tv"
        // Android 7: the oldest TV whose web view still gets updates.
        minSdk = 24
        targetSdk = 36
        versionCode = 1
        versionName = "1.0"
    }
    buildFeatures { buildConfig = true }

    flavorDimensions += "server"
    productFlavors {
        create("live") {
            dimension = "server"
            buildConfigField("String", "SITE", "\"https://amaraguest.stellaxafe.com\"")
            resValue("string", "app_name", "Amara Guest")
        }
        create("trial") {
            dimension = "server"
            applicationIdSuffix = ".testing"
            buildConfigField("String", "SITE", "\"https://amaraguest-testing.stellaxafe.com\"")
            resValue("string", "app_name", "Amara Guest Testing")
        }
    }

    signingConfigs {
        if (keyFile != null) create("ours") {
            storeFile = file(keyFile)
            storePassword = System.getenv("TV_KEY_PASSWORD")
            keyAlias = "amara-guest-tv"
            keyPassword = System.getenv("TV_KEY_PASSWORD")
        }
    }
    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"))
            signingConfig = signingConfigs.findByName("ours")
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}
kotlin { jvmToolchain(21) }
kotlin { compilerOptions { jvmTarget.set(org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17) } }
