package uz.maktab25.app;

import android.app.Activity;
import android.app.Notification;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.res.AssetManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.lang.reflect.Method;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicInteger;

import javax.net.ssl.HttpsURLConnection;

public class MainActivity extends Activity {
    private static final int FILE_CHOOSER_REQ = 2501;
    private static final int NOTIF_PERM_REQ = 2502;
    private static final String CHANNEL_ID = "maktab25_news";
    private static final String PRIMARY_BACKEND_URL = "https://sur-jar-25maktab.uz";
    private static final String FALLBACK_BACKEND_URL =
            "https://ais-pre-wm5qg6cx6vywvxob4wy2ha-1007791991635.asia-southeast1.run.app";

    private WebView webView;
    private ServerSocket serverSocket;
    private ExecutorService serverPool;
    private volatile boolean running = true;
    private ValueCallback<Uri[]> fileUploadCallback;
    private final AtomicInteger notifIdCounter = new AtomicInteger(100);

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        if (Build.VERSION.SDK_INT >= 21) {
            getWindow().setStatusBarColor(Color.parseColor("#0A1730"));
            getWindow().setNavigationBarColor(Color.parseColor("#0A1730"));
        }

        requestNotificationPermissionIfNeeded();
        ensureNotificationChannel();

        webView = new WebView(this);
        webView.setBackgroundColor(Color.parseColor("#0A1730"));
        webView.setFitsSystemWindows(true);
        setContentView(webView);

        WebSettings ws = webView.getSettings();
        ws.setJavaScriptEnabled(true);
        ws.setDomStorageEnabled(true);
        ws.setDatabaseEnabled(true);
        ws.setAllowFileAccess(false);
        ws.setUseWideViewPort(true);
        ws.setLoadWithOverviewMode(true);
        ws.setTextZoom(100);
        ws.setLayoutAlgorithm(WebSettings.LayoutAlgorithm.NORMAL);
        ws.setSupportZoom(false);
        ws.setBuiltInZoomControls(false);
        ws.setDisplayZoomControls(false);
        ws.setCacheMode(WebSettings.LOAD_DEFAULT);
        ws.setUserAgentString(ws.getUserAgentString() + " Maktab25AndroidApp/1.5");
        if (Build.VERSION.SDK_INT >= 21) {
            ws.setMixedContentMode(WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE);
        }

        webView.addJavascriptInterface(new Maktab25Bridge(), "Maktab25Bridge");

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                if (url == null) return false;
                if (url.startsWith("http://127.0.0.1:") || url.startsWith("http://localhost:")) {
                    return false;
                }
                if (url.startsWith("tel:") || url.startsWith("mailto:") || url.startsWith("https://") || url.startsWith("http://")) {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
                    } catch (Exception ignored) {
                    }
                    return true;
                }
                return false;
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(
                    WebView view,
                    ValueCallback<Uri[]> callback,
                    FileChooserParams params
            ) {
                if (fileUploadCallback != null) {
                    fileUploadCallback.onReceiveValue(null);
                }
                fileUploadCallback = callback;
                try {
                    Intent intent = params.createIntent();
                    startActivityForResult(intent, FILE_CHOOSER_REQ);
                    return true;
                } catch (Exception e) {
                    fileUploadCallback = null;
                    return false;
                }
            }
        });

        startEmbeddedServerAndLoad();
    }

    private void requestNotificationPermissionIfNeeded() {
        if (Build.VERSION.SDK_INT >= 33) {
            try {
                Method checkMethod = Activity.class.getMethod("checkSelfPermission", String.class);
                int status = (Integer) checkMethod.invoke(this, "android.permission.POST_NOTIFICATIONS");
                if (status != PackageManager.PERMISSION_GRANTED) {
                    Method reqMethod = Activity.class.getMethod("requestPermissions", String[].class, int.class);
                    reqMethod.invoke(this, new String[]{"android.permission.POST_NOTIFICATIONS"}, NOTIF_PERM_REQ);
                }
            } catch (Exception ignored) {
            }
        }
    }

    private void ensureNotificationChannel() {
        if (Build.VERSION.SDK_INT >= 26) {
            try {
                NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
                if (nm == null) return;
                Class<?> channelCls = Class.forName("android.app.NotificationChannel");
                Object channel = channelCls
                        .getConstructor(String.class, CharSequence.class, int.class)
                        .newInstance(CHANNEL_ID, "25-maktab Yangiliklari", 4);
                NotificationManager.class
                        .getMethod("createNotificationChannel", channelCls)
                        .invoke(nm, channel);
            } catch (Exception ignored) {
            }
        }
    }

    public final class Maktab25Bridge {
        @JavascriptInterface
        public boolean saveImage(String filename, String dataUrl) {
            if (dataUrl == null || dataUrl.isEmpty()) {
                return false;
            }
            try {
                String cleanName = (filename == null || filename.trim().isEmpty())
                        ? "25-maktab-jadval.png"
                        : filename.replaceAll("[^a-zA-Z0-9._-]", "-");
                String base64Payload = dataUrl;
                int commaIdx = dataUrl.indexOf(',');
                if (commaIdx >= 0) {
                    base64Payload = dataUrl.substring(commaIdx + 1);
                }
                byte[] imageBytes = Base64.decode(base64Payload, Base64.DEFAULT);
                if (imageBytes == null || imageBytes.length == 0) {
                    return false;
                }

                boolean saved = false;
                if (Build.VERSION.SDK_INT >= 29) {
                    try {
                        ContentResolver resolver = getContentResolver();
                        ContentValues values = new ContentValues();
                        values.put(MediaStore.Images.Media.DISPLAY_NAME, cleanName);
                        values.put(MediaStore.Images.Media.MIME_TYPE, "image/png");
                        values.put("relative_path", Environment.DIRECTORY_PICTURES + "/25-maktab");
                        Uri uri = resolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values);
                        if (uri != null) {
                            try (OutputStream os = resolver.openOutputStream(uri)) {
                                if (os != null) {
                                    os.write(imageBytes);
                                    os.flush();
                                    saved = true;
                                }
                            }
                        }
                    } catch (Exception ignored) {
                    }
                }

                if (!saved) {
                    File dir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_PICTURES);
                    if (dir == null) {
                        dir = getExternalFilesDir(Environment.DIRECTORY_PICTURES);
                    }
                    if (dir != null) {
                        File appDir = new File(dir, "25-maktab");
                        if (!appDir.exists()) {
                            //noinspection ResultOfMethodCallIgnored
                            appDir.mkdirs();
                        }
                        File outFile = new File(appDir, cleanName);
                        try (FileOutputStream fos = new FileOutputStream(outFile)) {
                            fos.write(imageBytes);
                            fos.flush();
                            saved = true;
                        }
                        Intent scanIntent = new Intent(Intent.ACTION_MEDIA_SCANNER_SCAN_FILE, Uri.fromFile(outFile));
                        sendBroadcast(scanIntent);
                    }
                }

                if (saved) {
                    runOnUiThread(new Runnable() {
                        @Override
                        public void run() {
                            Toast.makeText(MainActivity.this, "Jadval rasmi Pictures/25-maktab papkasiga saqlandi!", Toast.LENGTH_SHORT).show();
                        }
                    });
                }
                return saved;
            } catch (Exception e) {
                return false;
            }
        }

        @JavascriptInterface
        public boolean showNotification(String title, String body) {
            try {
                ensureNotificationChannel();
                NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
                if (nm == null) return false;

                Intent openIntent = new Intent(MainActivity.this, MainActivity.class);
                openIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
                int flags = PendingIntent.FLAG_UPDATE_CURRENT;
                if (Build.VERSION.SDK_INT >= 23) {
                    flags |= PendingIntent.FLAG_IMMUTABLE;
                }
                PendingIntent pi = PendingIntent.getActivity(MainActivity.this, 0, openIntent, flags);

                String notifTitle = title != null && !title.isEmpty() ? title : "25-sonli maktab";
                String notifBody = body != null ? body : "";
                Notification.Builder builder = new Notification.Builder(MainActivity.this)
                        .setSmallIcon(R.mipmap.ic_launcher)
                        .setContentTitle(notifTitle)
                        .setContentText(notifBody)
                        .setStyle(new Notification.BigTextStyle().bigText(notifBody))
                        .setAutoCancel(true)
                        .setContentIntent(pi);

                if (Build.VERSION.SDK_INT >= 26) {
                    try {
                        Notification.Builder.class
                                .getMethod("setChannelId", String.class)
                                .invoke(builder, CHANNEL_ID);
                    } catch (Exception ignored) {
                    }
                }

                nm.notify(notifIdCounter.incrementAndGet(), builder.build());
                return true;
            } catch (Exception e) {
                return false;
            }
        }
    }

    private void startEmbeddedServerAndLoad() {
        try {
            serverSocket = new ServerSocket(0, 50, InetAddress.getByName("127.0.0.1"));
            final int port = serverSocket.getLocalPort();
            serverPool = Executors.newFixedThreadPool(8);

            Thread acceptThread = new Thread(new Runnable() {
                @Override
                public void run() {
                    while (running && serverSocket != null && !serverSocket.isClosed()) {
                        try {
                            final Socket client = serverSocket.accept();
                            serverPool.execute(new Runnable() {
                                @Override
                                public void run() {
                                    handleClient(client);
                                }
                            });
                        } catch (IOException ignored) {
                        }
                    }
                }
            }, "m25-httpd");
            acceptThread.setDaemon(true);
            acceptThread.start();

            webView.loadUrl("http://127.0.0.1:" + port + "/");
        } catch (IOException e) {
            webView.loadData(
                    "<html><body style='background:#0A1730;color:#fff;font-family:sans-serif;padding:32px'><h2>25-maktab</h2><p>Ilovani ishga tushirishda xatolik.</p></body></html>",
                    "text/html",
                    "UTF-8"
            );
        }
    }

    private void handleClient(Socket socket) {
        try (Socket s = socket) {
            s.setSoTimeout(15000);
            s.setTcpNoDelay(true);
            BufferedInputStream in = new BufferedInputStream(s.getInputStream());
            OutputStream out = s.getOutputStream();

            String requestLine = readLine(in);
            if (requestLine == null || requestLine.isEmpty()) {
                return;
            }
            String[] parts = requestLine.split(" ");
            String method = parts.length > 0 ? parts[0].toUpperCase(Locale.US) : "GET";
            String rawTarget = parts.length > 1 ? parts[1] : "/";

            int contentLength = 0;
            while (true) {
                String headerLine = readLine(in);
                if (headerLine == null || headerLine.isEmpty()) {
                    break;
                }
                int colon = headerLine.indexOf(':');
                if (colon > 0) {
                    String hName = headerLine.substring(0, colon).trim().toLowerCase(Locale.US);
                    String hVal = headerLine.substring(colon + 1).trim();
                    if ("content-length".equals(hName)) {
                        try {
                            contentLength = Math.min(Integer.parseInt(hVal), 65536);
                        } catch (NumberFormatException ignored) {
                        }
                    }
                }
            }

            byte[] reqBody = new byte[0];
            if (contentLength > 0) {
                reqBody = new byte[contentLength];
                int readTotal = 0;
                while (readTotal < contentLength) {
                    int n = in.read(reqBody, readTotal, contentLength - readTotal);
                    if (n < 0) break;
                    readTotal += n;
                }
            }

            int qIdx = rawTarget.indexOf('?');
            String path = qIdx >= 0 ? rawTarget.substring(0, qIdx) : rawTarget;

            if ("GET".equals(method) && "/api/health".equals(path)) {
                sendResponse(out, 200, "application/json; charset=utf-8", "{\"ok\":true}".getBytes(StandardCharsets.UTF_8));
                return;
            }

            if ("GET".equals(method) && "/api/app-package".equals(path)) {
                sendResponse(
                        out,
                        200,
                        "application/json; charset=utf-8",
                        "{\"ok\":true,\"available\":false,\"filename\":\"25-maktab.apk\",\"downloadUrl\":null,\"sizeBytes\":null,\"iosProfileUrl\":\"/25-maktab.mobileconfig\"}"
                                .getBytes(StandardCharsets.UTF_8)
                );
                return;
            }

            if ("POST".equals(method) && "/api/admissions".equals(path)) {
                proxyAdmissions(out, reqBody);
                return;
            }

            if (!"GET".equals(method) && !"HEAD".equals(method)) {
                sendResponse(out, 405, "application/json; charset=utf-8", "{\"ok\":false}".getBytes(StandardCharsets.UTF_8));
                return;
            }

            String cleanPath = path.replace("..", "");
            if ("/".equals(cleanPath) || cleanPath.isEmpty()) {
                cleanPath = "/index.html";
            }
            if (cleanPath.startsWith("/")) {
                cleanPath = cleanPath.substring(1);
            }

            byte[] assetBytes = readAsset("www/" + cleanPath);
            String servedPath = cleanPath;
            if (assetBytes == null) {
                assetBytes = readAsset("www/index.html");
                servedPath = "index.html";
            }

            if (assetBytes == null) {
                sendResponse(out, 404, "text/plain; charset=utf-8", "Not found".getBytes(StandardCharsets.UTF_8));
                return;
            }

            sendAssetResponse(out, servedPath, guessMimeType(servedPath), "HEAD".equals(method) ? new byte[0] : assetBytes);
        } catch (IOException ignored) {
        }
    }

    private static final class ProxyResult {
        final int code;
        final byte[] body;
        final boolean transportError;

        ProxyResult(int code, byte[] body, boolean transportError) {
            this.code = code;
            this.body = body;
            this.transportError = transportError;
        }
    }

    private ProxyResult postAdmissionsToUrl(String baseUrl, byte[] reqBody) {
        HttpsURLConnection conn = null;
        try {
            URL url = new URL(baseUrl + "/api/admissions");
            conn = (HttpsURLConnection) url.openConnection();
            conn.setRequestMethod("POST");
            conn.setConnectTimeout(8000);
            conn.setReadTimeout(12000);
            conn.setDoOutput(true);
            conn.setRequestProperty("Content-Type", "application/json; charset=utf-8");

            try (OutputStream os = conn.getOutputStream()) {
                os.write(reqBody);
            }

            int code = conn.getResponseCode();
            InputStream respStream = code >= 400 ? conn.getErrorStream() : conn.getInputStream();
            byte[] respBytes = respStream != null ? readAll(respStream) : new byte[0];
            return new ProxyResult(code, respBytes, false);
        } catch (Exception e) {
            return new ProxyResult(502, new byte[0], true);
        } finally {
            if (conn != null) {
                conn.disconnect();
            }
        }
    }

    private void proxyAdmissions(OutputStream out, byte[] reqBody) throws IOException {
        ProxyResult result = postAdmissionsToUrl(PRIMARY_BACKEND_URL, reqBody);
        if (result.transportError || result.code == 404 || result.code >= 500) {
            ProxyResult fallback = postAdmissionsToUrl(FALLBACK_BACKEND_URL, reqBody);
            if (!fallback.transportError && fallback.code != 404) {
                result = fallback;
            }
        }

        if (result.transportError) {
            String errJson = "{\"ok\":false,\"code\":\"NETWORK_ERROR\",\"error\":\"Internet aloqasi yoki Telegram serveri bilan bog'lanishda xatolik.\"}";
            sendResponse(out, 502, "application/json; charset=utf-8", errJson.getBytes(StandardCharsets.UTF_8));
            return;
        }

        if (result.code == 404) {
            String errJson = "{\"ok\":false,\"code\":\"BACKEND_NOT_PUBLISHED\",\"error\":\"Onlayn qabul serveri hali nashr qilinmagan. Domen DNS sozlamasini tekshiring.\"}";
            sendResponse(out, 503, "application/json; charset=utf-8", errJson.getBytes(StandardCharsets.UTF_8));
            return;
        }

        sendResponse(out, result.code, "application/json; charset=utf-8", result.body);
    }

    private byte[] readAsset(String assetPath) {
        AssetManager assets = getAssets();
        try (InputStream is = assets.open(assetPath)) {
            return readAll(is);
        } catch (IOException e) {
            return null;
        }
    }

    private static byte[] readAll(InputStream is) throws IOException {
        ByteArrayOutputStream buffer = new ByteArrayOutputStream();
        byte[] chunk = new byte[8192];
        int n;
        while ((n = is.read(chunk)) != -1) {
            buffer.write(chunk, 0, n);
        }
        return buffer.toByteArray();
    }

    private static String readLine(InputStream in) throws IOException {
        ByteArrayOutputStream line = new ByteArrayOutputStream();
        int b;
        while ((b = in.read()) != -1) {
            if (b == '\n') break;
            if (b != '\r') line.write(b);
            if (line.size() > 8192) break;
        }
        if (b == -1 && line.size() == 0) return null;
        return new String(line.toByteArray(), StandardCharsets.UTF_8);
    }

    private static void sendResponse(OutputStream out, int status, String contentType, byte[] body) throws IOException {
        sendResponseWithCache(out, status, contentType, body, "no-cache");
    }

    private static void sendAssetResponse(OutputStream out, String servedPath, String contentType, byte[] body) throws IOException {
        String lower = servedPath.toLowerCase(Locale.US);
        String cacheHeader = (lower.startsWith("assets/") || lower.endsWith(".png") || lower.endsWith(".svg") || lower.endsWith(".woff2"))
                ? "public, max-age=86400"
                : "no-cache";
        sendResponseWithCache(out, 200, contentType, body, cacheHeader);
    }

    private static void sendResponseWithCache(OutputStream out, int status, String contentType, byte[] body, String cacheControl) throws IOException {
        String reason = status == 200 ? "OK" : (status == 404 ? "Not Found" : "Error");
        String headers = "HTTP/1.1 " + status + " " + reason + "\r\n"
                + "Content-Type: " + contentType + "\r\n"
                + "Content-Length: " + body.length + "\r\n"
                + "Cache-Control: " + cacheControl + "\r\n"
                + "Connection: close\r\n\r\n";
        out.write(headers.getBytes(StandardCharsets.US_ASCII));
        out.write(body);
        out.flush();
    }

    private static String guessMimeType(String path) {
        String lower = path.toLowerCase(Locale.US);
        if (lower.endsWith(".html")) return "text/html; charset=utf-8";
        if (lower.endsWith(".js") || lower.endsWith(".mjs")) return "application/javascript; charset=utf-8";
        if (lower.endsWith(".css")) return "text/css; charset=utf-8";
        if (lower.endsWith(".json") || lower.endsWith(".webmanifest")) return "application/manifest+json; charset=utf-8";
        if (lower.endsWith(".png")) return "image/png";
        if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
        if (lower.endsWith(".svg")) return "image/svg+xml";
        if (lower.endsWith(".webp")) return "image/webp";
        if (lower.endsWith(".woff2")) return "font/woff2";
        return "application/octet-stream";
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode == FILE_CHOOSER_REQ && fileUploadCallback != null) {
            Uri[] results = null;
            if (Build.VERSION.SDK_INT >= 21) {
                results = WebChromeClient.FileChooserParams.parseResult(resultCode, data);
            }
            if (results == null && resultCode == RESULT_OK && data != null) {
                String dataString = data.getDataString();
                if (dataString != null) {
                    results = new Uri[]{Uri.parse(dataString)};
                }
            }
            fileUploadCallback.onReceiveValue(results);
            fileUploadCallback = null;
            return;
        }
        super.onActivityResult(requestCode, resultCode, data);
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }

    @Override
    protected void onDestroy() {
        running = false;
        try {
            if (serverSocket != null) serverSocket.close();
        } catch (IOException ignored) {
        }
        if (serverPool != null) {
            serverPool.shutdownNow();
        }
        if (webView != null) {
            webView.destroy();
        }
        super.onDestroy();
    }
}
