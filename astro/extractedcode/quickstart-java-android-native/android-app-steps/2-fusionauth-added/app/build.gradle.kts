plugins {
    id("com.android.application")
}

android {
    namespace = "io.fusionauth.quickstart"
    compileSdk = 36

    defaultConfig {
        applicationId = "io.fusionauth.quickstart"
        minSdk = 26
        targetSdk = 36
        versionCode = 1
        versionName = "1.0"
        manifestPlaceholders["appAuthRedirectScheme"] = "io.fusionauth.quickstart"
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

dependencies {
    implementation("androidx.appcompat:appcompat:1.8.0")
    implementation("com.google.android.material:material:1.14.0")
    implementation("net.openid:appauth:0.11.1")
}
