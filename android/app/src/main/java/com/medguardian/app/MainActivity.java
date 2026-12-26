package com.medguardian.app;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.view.ViewGroup;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.TextView;
import android.widget.Toast;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;

/**
 * MedGuardian Native Android Shell.
 * Bundles the full Luminous Healthcare React UI offline in assets/www/ with native
 * camera, microphone, file-chooser, and backend server URL configuration.
 */
public class MainActivity extends Activity {

    private static final String PREFS = "medguardian_prefs";
    private static final String KEY_BACKEND_URL = "backend_url";
    private static final String LOCAL_ASSET_HOST = "appassets.medguardian.local";
    private static final int REQ_PERMISSIONS = 1001;
    private static final int REQ_FILE_CHOOSER = 1002;

    private WebView webView;
    private ValueCallback<Uri[]> filePathCallback;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        requestClinicalPermissions();

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.parseColor("#E4ECFA"));

        webView = new WebView(this);
        webView.setLayoutParams(new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
        ));

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(true);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (LOCAL_ASSET_HOST.equals(uri.getHost())) {
                    return serveBundledAsset(uri.getPath());
                }
                return super.shouldInterceptRequest(view, request);
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                String url = uri.toString();
                if (url.contains("/dossier.pdf") || url.contains(".ics")) {
                    Intent i = new Intent(Intent.ACTION_VIEW, uri);
                    startActivity(i);
                    return true;
                }
                return false;
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(final PermissionRequest request) {
                runOnUiThread(() -> request.grant(request.getResources()));
            }

            @Override
            public boolean onShowFileChooser(
                    WebView webView,
                    ValueCallback<Uri[]> callback,
                    FileChooserParams params
            ) {
                if (filePathCallback != null) {
                    filePathCallback.onReceiveValue(null);
                }
                filePathCallback = callback;
                try {
                    Intent intent = params.createIntent();
                    startActivityForResult(intent, REQ_FILE_CHOOSER);
                    return true;
                } catch (Exception e) {
                    filePathCallback = null;
                    return false;
                }
            }
        });

        root.addView(webView);

        TextView serverBadge = new TextView(this);
        serverBadge.setText("API");
        serverBadge.setTextColor(Color.WHITE);
        serverBadge.setTextSize(11f);
        serverBadge.setBackgroundColor(Color.parseColor("#CC151926"));
        serverBadge.setPadding(24, 10, 24, 10);
        FrameLayout.LayoutParams badgeParams = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
        );
        badgeParams.gravity = Gravity.TOP | Gravity.END;
        badgeParams.setMargins(0, 140, 24, 0);
        serverBadge.setLayoutParams(badgeParams);
        serverBadge.setOnClickListener(v -> showBackendConfigDialog());
        root.addView(serverBadge);

        setContentView(root);
        webView.loadUrl("https://" + LOCAL_ASSET_HOST + "/index.html");
    }

    private String getBackendUrl() {
        SharedPreferences prefs = getSharedPreferences(PREFS, MODE_PRIVATE);
        return prefs.getString(KEY_BACKEND_URL, getString(R.string.default_backend_url));
    }

    private void showBackendConfigDialog() {
        EditText input = new EditText(this);
        input.setText(getBackendUrl());
        input.setHint("https://your-medguardian-server.onrender.com");
        input.setSingleLine(true);

        new AlertDialog.Builder(this)
                .setTitle("MedGuardian API Server")
                .setMessage("Enter your deployed MedGuardian HTTPS backend URL (or http://10.0.2.2:8000 for emulator):")
                .setView(input)
                .setPositiveButton("Save & Reload", (dialog, which) -> {
                    String val = input.getText().toString().trim();
                    if (val.endsWith("/")) {
                        val = val.substring(0, val.length() - 1);
                    }
                    getSharedPreferences(PREFS, MODE_PRIVATE)
                            .edit()
                            .putString(KEY_BACKEND_URL, val)
                            .apply();
                    Toast.makeText(this, "API Server updated", Toast.LENGTH_SHORT).show();
                    webView.loadUrl("https://" + LOCAL_ASSET_HOST + "/index.html");
                })
                .setNegativeButton("Cancel", null)
                .show();
    }

    private WebResourceResponse serveBundledAsset(String rawPath) {
        String path = (rawPath == null || rawPath.isEmpty() || "/".equals(rawPath)) ? "index.html" : rawPath;
        if (path.startsWith("/")) {
            path = path.substring(1);
        }
        String assetPath = "www/" + path;
        try {
            InputStream is = getAssets().open(assetPath);
            String mime = guessMime(path);
            if ("index.html".equals(path)) {
                byte[] bytes = is.readAllBytes();
                is.close();
                String html = new String(bytes, StandardCharsets.UTF_8);
                String apiBase = getBackendUrl().replace("\"", "\\\"");
                String injection = "<script>window.__MEDGUARDIAN_API_BASE__=\"" + apiBase + "\";</script>";
                html = html.replace("</head>", injection + "</head>");
                return new WebResourceResponse(
                        "text/html",
                        "utf-8",
                        new ByteArrayInputStream(html.getBytes(StandardCharsets.UTF_8))
                );
            }
            return new WebResourceResponse(mime, "utf-8", is);
        } catch (IOException e) {
            return new WebResourceResponse("text/plain", "utf-8", new ByteArrayInputStream("Not found".getBytes()));
        }
    }

    private String guessMime(String path) {
        if (path.endsWith(".html")) return "text/html";
        if (path.endsWith(".js") || path.endsWith(".mjs")) return "application/javascript";
        if (path.endsWith(".css")) return "text/css";
        if (path.endsWith(".svg")) return "image/svg+xml";
        if (path.endsWith(".png")) return "image/png";
        if (path.endsWith(".jpg") || path.endsWith(".jpeg")) return "image/jpeg";
        if (path.endsWith(".json")) return "application/json";
        return "application/octet-stream";
    }

    private void requestClinicalPermissions() {
        List<String> needed = new ArrayList<>();
        String[] perms = new String[]{
                Manifest.permission.CAMERA,
                Manifest.permission.RECORD_AUDIO
        };
        for (String p : perms) {
            if (checkSelfPermission(p) != PackageManager.PERMISSION_GRANTED) {
                needed.add(p);
            }
        }
        if (Build.VERSION.SDK_INT >= 33 &&
                checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            needed.add(Manifest.permission.POST_NOTIFICATIONS);
        }
        if (!needed.isEmpty()) {
            requestPermissions(needed.toArray(new String[0]), REQ_PERMISSIONS);
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode == REQ_FILE_CHOOSER && filePathCallback != null) {
            Uri[] results = WebChromeClient.FileChooserParams.parseResult(resultCode, data);
            filePathCallback.onReceiveValue(results);
            filePathCallback = null;
        } else {
            super.onActivityResult(requestCode, resultCode, data);
        }
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }
}
