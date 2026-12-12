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
import android.net.ConnectivityManager;
import android.net.NetworkInfo;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.webkit.CookieManager;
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
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicInteger;

import javax.net.ssl.HttpsURLConnection;

public class MainActivity extends Activity {
    private static final int FILE_CHOOSER_REQ = 2501;
    private static final int NOTIF_PERM_REQ = 2502;
    private static final String CHANNEL_ID = "maktab25_news";
    private static final String PRIMARY_BACKEND_URL = "https://sur-jar-25maktab.uz";
    private static final int MAX_PROXY_BODY_BYTES = 4 * 1024 * 1024;

    private WebView webView;
    private ServerSocket serverSocket;
    private ExecutorService serverPool;
    private volatile boolean running = true;
    private volatile int localServerPort = 0;
    private volatile boolean mainPageLoaded = false;
    private volatile boolean fellBackToLocal = false;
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

        CookieManager cookieManager = CookieManager.getInstance();
        cookieManager.setAcceptCookie(true);
        if (Build.VERSION.SDK_INT >= 21) {
            cookieManager.setAcceptThirdPartyCookies(webView, true);
        }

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
        ws.setUserAgentString(ws.getUserAgentString() + " Maktab25AndroidApp/1.6");
        if (Build.VERSION.SDK_INT >= 21) {
            ws.setMixedContentMode(WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE);
        }

        webView.addJavascriptInterface(new Maktab25Bridge(), "Maktab25Bridge");

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                if (url == null) return false;
                String lower = url.toLowerCase(Locale.US);
                boolean isLocal = lower.startsWith("http://127.0.0.1:") || lower.startsWith("http://localhost:");
                boolean isPortal = lower.startsWith(PRIMARY_BACKEND_URL) || lower.startsWith("http://sur-jar-25maktab.uz");

                if (isPortal || isLocal) {
                    if (lower.endsWith(".apk") || lower.endsWith(".mobileconfig") || lower.contains("/api/ios-profile")) {
                        openExternally(url);
                        return true;
                    }
                    return false;
                }

                if (lower.startsWith("tel:") || lower.startsWith("mailto:") || lower.startsWith("tg:") || lower.startsWith("https://") || lower.startsWith("http://")) {
                    openExternally(url);
                    return true;
                }
                return false;
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                if (url != null && url.startsWith(PRIMARY_BACKEND_URL)) {
                    mainPageLoaded = true;
                }
                if (Build.VERSION.SDK_INT >= 21) {
                    try {
                        CookieManager.getInstance().flush();
                    } catch (Exception ignored) {
                    }
                }
            }

            @Override
            @SuppressWarnings("deprecation")
            public void onReceivedError(WebView view, int errorCode, String description, String failingUrl) {
                if (!fellBackToLocal && !mainPageLoaded && failingUrl != null && failingUrl.startsWith(PRIMARY_BACKEND_URL) && localServerPort > 0) {
                    fellBackToLocal = true;
                    view.loadUrl("http://127.0.0.1:" + localServerPort + "/");
                }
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
                    startActivityForResult(Intent.createChooser(intent, "Fayl tanlash"), FILE_CHOOSER_REQ);
                    return true;
                } catch (Exception e) {
                    try {
                        Intent fallback = new Intent(Intent.ACTION_GET_CONTENT);
                        fallback.addCategory(Intent.CATEGORY_OPENABLE);
                        fallback.setType("image/*");
                        startActivityForResult(Intent.createChooser(fallback, "Rasm tanlash"), FILE_CHOOSER_REQ);
                        return true;
                    } catch (Exception ignored) {
                        fileUploadCallback = null;
                        return false;
                    }
                }
            }
        });

        startEmbeddedServerAndLoad();
    }

    private void openExternally(String url) {
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
        } catch (Exception ignored) {
        }
    }

    private boolean isNetworkAvailable() {
        try {
            ConnectivityManager cm = (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
            if (cm == null) return true;
            NetworkInfo info = cm.getActiveNetworkInfo();
            return info != null && info.isConnected();
        } catch (Exception e) {
            return true;
        }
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
            localServerPort = serverSocket.getLocalPort();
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

            if (isNetworkAvailable()) {
                webView.loadUrl(PRIMARY_BACKEND_URL + "/");
            } else {
                fellBackToLocal = true;
                webView.loadUrl("http://127.0.0.1:" + localServerPort + "/");
            }
        } catch (IOException e) {
            if (isNetworkAvailable()) {
                webView.loadUrl(PRIMARY_BACKEND_URL + "/");
            } else {
                webView.loadData(
                        "<html><body style='background:#0A1730;color:#fff;font-family:sans-serif;padding:32px'><h2>25-maktab</h2><p>Ilovani ishga tushirishda xatolik.</p></body></html>",
                        "text/html",
                        "UTF-8"
                );
            }
        }
    }

    private void handleClient(Socket socket) {
        try (Socket s = socket) {
            s.setSoTimeout(20000);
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
            String reqContentType = "application/json; charset=utf-8";
            String reqAuth = "";
            String reqCookie = "";
            String reqWith = "";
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
                            contentLength = Math.min(Math.max(0, Integer.parseInt(hVal)), MAX_PROXY_BODY_BYTES);
                        } catch (NumberFormatException ignored) {
                        }
                    } else if ("content-type".equals(hName)) {
                        reqContentType = hVal;
                    } else if ("authorization".equals(hName)) {
                        reqAuth = hVal;
                    } else if ("cookie".equals(hName)) {
                        reqCookie = hVal;
                    } else if ("x-requested-with".equals(hName)) {
                        reqWith = hVal;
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
                if (readTotal < contentLength) {
                    byte[] trimmedBody = new byte[readTotal];
                    System.arraycopy(reqBody, 0, trimmedBody, 0, readTotal);
                    reqBody = trimmedBody;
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

            // Proxy ALL /api/* calls to live Cloudflare Worker & D1 database
            if (path.startsWith("/api/")) {
                proxyApiRequest(out, method, rawTarget, reqContentType, reqAuth, reqCookie, reqWith, reqBody);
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

    private void proxyApiRequest(
            OutputStream out,
            String method,
            String rawTarget,
            String reqContentType,
            String reqAuth,
            String reqCookie,
            String reqWith,
            byte[] reqBody
    ) throws IOException {
        HttpsURLConnection conn = null;
        try {
            String target = rawTarget.startsWith("/") ? rawTarget : "/" + rawTarget;
            URL url = new URL(PRIMARY_BACKEND_URL + target);
            conn = (HttpsURLConnection) url.openConnection();
            conn.setRequestMethod(method);
            conn.setConnectTimeout(10000);
            conn.setReadTimeout(15000);
            conn.setRequestProperty("Accept", "application/json");
            if (!reqAuth.isEmpty()) {
                conn.setRequestProperty("Authorization", reqAuth);
            }
            if (!reqCookie.isEmpty()) {
                conn.setRequestProperty("Cookie", reqCookie);
            }
            if (!reqWith.isEmpty()) {
                conn.setRequestProperty("X-Requested-With", reqWith);
            } else {
                conn.setRequestProperty("X-Requested-With", "Maktab25Portal");
            }

            boolean sendsBody = "POST".equals(method) || "PUT".equals(method) || "PATCH".equals(method);
            if (sendsBody && reqBody.length > 0) {
                conn.setDoOutput(true);
                conn.setRequestProperty("Content-Type", reqContentType);
                try (OutputStream os = conn.getOutputStream()) {
                    os.write(reqBody);
                }
            }

            int code = conn.getResponseCode();
            InputStream respStream = code >= 400 ? conn.getErrorStream() : conn.getInputStream();
            byte[] respBytes = respStream != null ? readAll(respStream) : new byte[0];
            String respContentType = conn.getContentType();
            if (respContentType == null || respContentType.isEmpty()) {
                respContentType = "application/json; charset=utf-8";
            }

            List<String> setCookies = new ArrayList<>();
            Map<String, List<String>> headerFields = conn.getHeaderFields();
            if (headerFields != null) {
                for (Map.Entry<String, List<String>> entry : headerFields.entrySet()) {
                    if (entry.getKey() != null && "set-cookie".equalsIgnoreCase(entry.getKey()) && entry.getValue() != null) {
                        for (String cookieLine : entry.getValue()) {
                            // Strip Secure attribute so localhost fallback WebView can store cookie if offline->online transition happened
                            String cleaned = cookieLine.replaceAll("(?i);\\s*Secure", "");
                            setCookies.add(cleaned);
                        }
                    }
                }
            }

            sendProxyResponse(out, code, respContentType, setCookies, "HEAD".equals(method) ? new byte[0] : respBytes);
        } catch (Exception e) {
            String errJson = "{\"ok\":false,\"code\":\"NETWORK_ERROR\",\"error\":\"Internet aloqasi yoki server bilan bog'lanishda xatolik.\"}";
            sendResponse(out, 502, "application/json; charset=utf-8", errJson.getBytes(StandardCharsets.UTF_8));
        } finally {
            if (conn != null) {
                conn.disconnect();
            }
        }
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

    private static void sendProxyResponse(
            OutputStream out,
            int status,
            String contentType,
            List<String> setCookies,
            byte[] body
    ) throws IOException {
        String reason = status == 200 ? "OK" : (status == 404 ? "Not Found" : "Response");
        StringBuilder sb = new StringBuilder();
        sb.append("HTTP/1.1 ").append(status).append(' ').append(reason).append("\r\n");
        sb.append("Content-Type: ").append(contentType).append("\r\n");
        sb.append("Content-Length: ").append(body.length).append("\r\n");
        sb.append("Cache-Control: no-store\r\n");
        if (setCookies != null) {
            for (String sc : setCookies) {
                sb.append("Set-Cookie: ").append(sc).append("\r\n");
            }
        }
        sb.append("Connection: close\r\n\r\n");
        out.write(sb.toString().getBytes(StandardCharsets.US_ASCII));
        out.write(body);
        out.flush();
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
    protected void onPause() {
        if (Build.VERSION.SDK_INT >= 21) {
            try {
                CookieManager.getInstance().flush();
            } catch (Exception ignored) {
            }
        }
        super.onPause();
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
        if (Build.VERSION.SDK_INT >= 21) {
            try {
                CookieManager.getInstance().flush();
            } catch (Exception ignored) {
            }
        }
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
