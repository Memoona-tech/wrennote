# Keep JavascriptInterface methods for WebView export bridge
-keepclassmembers class com.wrennote.app.MainActivity$WrenAndroidBridge {
    @android.webkit.JavascriptInterface <methods>;
}
