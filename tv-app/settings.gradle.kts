// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
// settings.gradle.kts: where the build finds its tools, and its one module.
pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}
dependencyResolutionManagement {
    repositories {
        google()
        mavenCentral()
    }
}
rootProject.name = "AmaraGuestTV"
include(":app")
