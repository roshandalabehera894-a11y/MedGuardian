#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
ANDROID_DIR="$ROOT_DIR/android"
APP_DIR="$ANDROID_DIR/app"
BUILD_DIR="$ANDROID_DIR/build/apk_pipeline"
RELEASES_DIR="$ROOT_DIR/releases"

JAVA_HOME="${JAVA_HOME:-/Users/roshandalabehera/.local/jdks/temurin-21/Contents/Home}"
ANDROID_SDK="${ANDROID_HOME:-/Users/roshandalabehera/Library/Android/sdk}"
BUILD_TOOLS="$ANDROID_SDK/build-tools/36.0.0"
ANDROID_JAR="$ANDROID_SDK/platforms/android-37.0/android.jar"

export PATH="$JAVA_HOME/bin:$BUILD_TOOLS:$PATH"

rm -rf "$BUILD_DIR"
mkdir -p "$BUILD_DIR/res_compiled" "$BUILD_DIR/gen" "$BUILD_DIR/classes" "$BUILD_DIR/dex" "$RELEASES_DIR"

rm -rf "$APP_DIR/src/main/assets/www"
mkdir -p "$APP_DIR/src/main/assets/www"
cp -R "$ROOT_DIR/frontend/dist/"* "$APP_DIR/src/main/assets/www/"

"$BUILD_TOOLS/aapt2" compile --dir "$APP_DIR/src/main/res" -o "$BUILD_DIR/res_compiled/resources.zip"

"$BUILD_TOOLS/aapt2" link \
  -o "$BUILD_DIR/unaligned.apk" \
  -I "$ANDROID_JAR" \
  --manifest "$APP_DIR/src/main/AndroidManifest.xml" \
  -A "$APP_DIR/src/main/assets" \
  --java "$BUILD_DIR/gen" \
  "$BUILD_DIR/res_compiled/resources.zip"

"$JAVA_HOME/bin/javac" \
  --release 17 \
  -classpath "$ANDROID_JAR" \
  -d "$BUILD_DIR/classes" \
  "$BUILD_DIR/gen/com/medguardian/app/R.java" \
  "$APP_DIR/src/main/java/com/medguardian/app/MainActivity.java"

CLASS_FILES=$(find "$BUILD_DIR/classes" -name "*.class")
"$BUILD_TOOLS/d8" --lib "$ANDROID_JAR" --min-api 26 --output "$BUILD_DIR/dex" $CLASS_FILES

(cd "$BUILD_DIR/dex" && zip -u "$BUILD_DIR/unaligned.apk" classes.dex)
"$BUILD_TOOLS/zipalign" -f -p 4 "$BUILD_DIR/unaligned.apk" "$BUILD_DIR/aligned.apk"

KEYSTORE="$BUILD_DIR/medguardian-debug.jks"
"$JAVA_HOME/bin/keytool" -genkeypair -v \
  -keystore "$KEYSTORE" \
  -storepass medguardian123 \
  -keypass medguardian123 \
  -alias medguardian \
  -keyalg RSA -keysize 2048 -validity 10000 \
  -dname "CN=MedGuardian, OU=HealthcareAI, O=MedGuardian, L=India, S=OD, C=IN" >/dev/null 2>&1

"$BUILD_TOOLS/apksigner" sign \
  --ks "$KEYSTORE" \
  --ks-pass pass:medguardian123 \
  --key-pass pass:medguardian123 \
  --ks-key-alias medguardian \
  --out "$RELEASES_DIR/MedGuardian.apk" \
  "$BUILD_DIR/aligned.apk"

"$BUILD_TOOLS/apksigner" verify --verbose "$RELEASES_DIR/MedGuardian.apk"
ls -lh "$RELEASES_DIR/MedGuardian.apk"
