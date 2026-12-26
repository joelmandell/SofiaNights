package bg.sofianights.app;

import android.Manifest;
import android.app.Activity;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.ScheduledThreadPoolExecutor;
import java.util.concurrent.TimeUnit;

/**
 * SofiaNights — a tiny native shell around the offline HTML5 game.
 * The whole game lives in assets/www and needs no network.
 */
public class MainActivity extends Activity {

    private WebView web;
    private final TramBridge tramBridge = new TramBridge();
    private final WeatherBridge weatherBridge = new WeatherBridge();
    private LocationManager lm;
    private LocationListener geoListener;
    private static final int GEO_PERM = 71;
    private static final int STEP_PERM = 72;
    private SensorManager sensors;
    private SensorEventListener stepListener;
    private float stepBase = -1f;
    private volatile boolean stepsWanted = false;
    private volatile long stepSessionToken = 0;
    private SensorEventListener headingListener;
    private boolean headingWanted = false;
    private long headingSent = 0;
    private int headingSession;
    private boolean headingPaused;
    private long headingSince;

    /**
     * The weather request is restricted to the same fixed Sofia observation
     * as the bundled browser adapter. No caller-supplied location or redirect.
     */
    public class WeatherBridge {
        private static final String ENDPOINT =
                "https://api.open-meteo.com/v1/forecast?latitude=42.6977&longitude=23.3219"
                + "&current=temperature_2m,apparent_temperature,is_day,weather_code,wind_speed_10m,snow_depth,wind_direction_10m"
                + "&timezone=Europe%2FSofia&timeformat=unixtime&wind_speed_unit=kmh&temperature_unit=celsius";
        private static final int LIMIT = 128 * 1024;
        private static final int TIMEOUT_MS = 30000;
        private final ExecutorService worker = Executors.newSingleThreadExecutor();
        private final ScheduledThreadPoolExecutor deadlines = new ScheduledThreadPoolExecutor(1);
        private Request active;
        private boolean paused;

        private class Request {
            final String id;
            HttpURLConnection connection;
            ScheduledFuture<?> deadline;
            boolean finished;
            Request(String id) { this.id = id; }
        }

        WeatherBridge() {
            deadlines.setRemoveOnCancelPolicy(true);
        }

        // A slow socket must never block the UI or the WebView bridge thread.
        private void disconnect(final HttpURLConnection conn) {
            if (conn != null) new Thread(new Runnable() {
                @Override public void run() { conn.disconnect(); }
            }, "weather-cancel").start();
        }

        @JavascriptInterface
        public synchronized void cancel(String id) {
            if (active == null || !active.id.equals(id)) return;
            active.deadline.cancel(false);
            disconnect(active.connection);
            active = null;
        }

        synchronized void setPaused(boolean value) {
            paused = value;
            if (paused && active != null) cancel(active.id);
        }

        synchronized void close() {
            setPaused(true);
            deadlines.shutdownNow();
            worker.shutdownNow();
        }

        private synchronized void finish(final Request request, String body, String error) {
            if (active != request || request.finished) return;
            request.finished = true;
            request.deadline.cancel(false);
            if (request.connection != null) disconnect(request.connection);
            final String js = "try{SofiaWeather.deliver("
                    + JSONObject.quote(request.id) + ","
                    + (body == null ? "null" : JSONObject.quote(body)) + ","
                    + (error == null ? "null" : JSONObject.quote(error)) + ")}catch(e){}";
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    synchronized (WeatherBridge.this) {
                        if (active != request) return;
                        active = null;
                    }
                    if (web != null) web.evaluateJavascript(js, null);
                }
            });
        }

        @JavascriptInterface
        public synchronized void get(final String url, final String cb) {
            if (paused || worker.isShutdown() || cb == null || !cb.matches("w[a-zA-Z0-9_-]{1,79}")) return;
            if (active != null) cancel(active.id);
            final Request request = new Request(cb);
            active = request;
            request.deadline = deadlines.schedule(new Runnable() {
                @Override public void run() { finish(request, null, "timeout"); }
            }, TIMEOUT_MS, TimeUnit.MILLISECONDS);
            if (!ENDPOINT.equals(url)) {
                finish(request, null, "weather endpoint not allowed");
                return;
            }
            worker.execute(new Runnable() {
                @Override
                public void run() {
                    String body = null;
                    String err = null;
                    HttpURLConnection conn = null;
                    try {
                        conn = (HttpURLConnection) new URL(ENDPOINT).openConnection();
                        synchronized (WeatherBridge.this) {
                            if (active != request || request.finished) return;
                            request.connection = conn;
                        }
                        conn.setInstanceFollowRedirects(false);
                        conn.setUseCaches(false);
                        conn.setConnectTimeout(8000);
                        conn.setReadTimeout(8000);
                        conn.setRequestProperty("Accept", "application/json");
                        conn.setRequestProperty("User-Agent", "SofiaNights/" + version());
                        int code = conn.getResponseCode();
                        if (code < 200 || code >= 300) throw new IllegalStateException("http " + code);
                        if (conn.getContentLength() > LIMIT) throw new IllegalStateException("oversize weather");
                        ByteArrayOutputStream bo = new ByteArrayOutputStream();
                        try (InputStream in = conn.getInputStream()) {
                            byte[] buf = new byte[4096];
                            int n;
                            while ((n = in.read(buf)) != -1) {
                                if (n > LIMIT - bo.size()) throw new IllegalStateException("oversize weather");
                                bo.write(buf, 0, n);
                            }
                        }
                        body = bo.toString("UTF-8");
                    } catch (Exception e) {
                        body = null;
                        err = describe(e);
                    } finally {
                        synchronized (WeatherBridge.this) { request.connection = null; }
                        if (conn != null) conn.disconnect();
                    }
                    finish(request, body, err);
                }
            });
        }
    }

    /**
     * GTFS Realtime proxy for the trams. Same shape as the weather bridge,
     * but the payload is protobuf, so the body goes back base64-encoded and
     * the web layer decodes it. The host and the path are pinned: the game
     * cannot be pointed anywhere else.
     */
    public class TramBridge {
        private final ExecutorService tramPool = Executors.newSingleThreadExecutor();

        private String active;
        private HttpURLConnection connection;
        private boolean paused;

        @JavascriptInterface
        public synchronized void cancel(String id) {
            if (id == null || !id.equals(active)) return;
            active = null;
            // Disconnect off the activity and WebView bridge threads.
            final HttpURLConnection cancelled = connection;
            connection = null;
            if (cancelled != null) new Thread(new Runnable() {
                @Override public void run() { cancelled.disconnect(); }
            }, "tram-cancel").start();
        }

        synchronized void setPaused(boolean value) {
            paused = value;
            if (paused) cancel(active);
        }

        synchronized void close() {
            setPaused(true);
            tramPool.shutdownNow();
        }

        @JavascriptInterface
        public synchronized void get(final String url, final String cb) {
            if (paused || cb == null || tramPool.isShutdown()) return;
            cancel(active);
            active = cb;
            tramPool.execute(new Runnable() {
                @Override
                public void run() {
                    String body = null;
                    String err = null;
                    HttpURLConnection conn = null;
                    try {
                        URL u = new URL(url);
                        if (!"https".equals(u.getProtocol()) || !"gtfs.sofiatraffic.bg".equals(u.getHost())
                                || !u.getPath().startsWith("/api/v1/")) {
                            throw new IllegalArgumentException("host not allowed");
                        }
                        conn = (HttpURLConnection) u.openConnection();
                        synchronized (TramBridge.this) {
                            if (!cb.equals(active)) return;
                            connection = conn;
                        }
                        conn.setInstanceFollowRedirects(false);
                        conn.setConnectTimeout(8000);
                        conn.setReadTimeout(10000);
                        conn.setRequestProperty("Accept", "application/x-protobuf, application/octet-stream");
                        conn.setRequestProperty("User-Agent", "SofiaNights/" + version());
                        int code = conn.getResponseCode();
                        if (code < 200 || code >= 300) throw new IllegalStateException("http " + code);
                        ByteArrayOutputStream bo = new ByteArrayOutputStream();
                        try (InputStream in = conn.getInputStream()) {
                            byte[] buf = new byte[8192];
                            int n;
                            while ((n = in.read(buf)) != -1) {
                                if (n > 4194304 - bo.size()) throw new IllegalStateException("oversize feed");
                                bo.write(buf, 0, n);
                            }
                        }
                        body = android.util.Base64.encodeToString(bo.toByteArray(), android.util.Base64.NO_WRAP);
                    } catch (Exception e) {
                        body = null;
                        err = describe(e);
                    } finally {
                        synchronized (TramBridge.this) {
                            if (connection == conn) connection = null;
                        }
                        if (conn != null) conn.disconnect();
                    }
                    final String js = "try{SofiaLive.deliver("
                            + JSONObject.quote(cb) + ","
                            + (body == null ? "null" : JSONObject.quote(body)) + ","
                            + (err == null ? "null" : JSONObject.quote(err)) + ")}catch(e){}";
                    runOnUiThread(new Runnable() {
                        @Override
                        public void run() {
                            synchronized (TramBridge.this) {
                                if (!cb.equals(active)) return;
                                active = null;
                            }
                            if (web != null) web.evaluateJavascript(js, null);
                        }
                    });
                }
            });
        }
    }

    /**
     * Pedometer. The phone counts the steps; the game pays for them. Nothing
     * leaves the device and the count is only ever a delta since the last
     * batch, so a reboot cannot be mistaken for a walk.
     */
    public class StepBridge {
        @JavascriptInterface
        public boolean available() {
            SensorManager m = (SensorManager) getSystemService(SENSOR_SERVICE);
            return m != null && (m.getDefaultSensor(Sensor.TYPE_STEP_COUNTER) != null
                    || m.getDefaultSensor(Sensor.TYPE_STEP_DETECTOR) != null);
        }

        @JavascriptInterface
        public String status() { return hasStepPerm() ? "granted" : "unknown"; }

        @JavascriptInterface
        public void ask() {
            runOnUiThread(new Runnable() {
                public void run() {
                    if (!hasStepPerm() && Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                        requestPermissions(new String[]{Manifest.permission.ACTIVITY_RECOGNITION}, STEP_PERM);
                    } else {
                        startSteps();
                    }
                }
            });
        }

        @JavascriptInterface
        public void start(final long session) { runOnUiThread(new Runnable() { public void run() { startSteps(session); } }); }

        @JavascriptInterface
        public void stop(final long session) { runOnUiThread(new Runnable() { public void run() { stopSteps(session); } }); }
    }

    private boolean hasStepPerm() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return true;
        return checkSelfPermission(Manifest.permission.ACTIVITY_RECOGNITION) == PackageManager.PERMISSION_GRANTED;
    }

    private void startSteps() { startSteps(stepSessionToken); }

    private void startSteps(final long session) {
        if (session < stepSessionToken) return;
        stepSessionToken = session;
        stepsWanted = true;
        if (!hasStepPerm()) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                requestPermissions(new String[]{Manifest.permission.ACTIVITY_RECOGNITION}, STEP_PERM);
            }
            return;
        }
        if (sensors == null) sensors = (SensorManager) getSystemService(SENSOR_SERVICE);
        if (sensors == null) return;
        if (stepListener != null) {
            try { sensors.unregisterListener(stepListener); } catch (Exception e) { /* ignore */ }
        }
        final long listenerSession = session;
        stepListener = new SensorEventListener() {
                @Override
                public void onSensorChanged(SensorEvent e) {
                    if (listenerSession != stepSessionToken || !stepsWanted) return;
                    if (e.sensor.getType() == Sensor.TYPE_STEP_COUNTER) {
                        float total = e.values[0];
                        /* the first reading is the whole day: it is the baseline,
                           not a walk we owe money for */
                        if (stepBase < 0) { stepBase = total; return; }
                        int delta = Math.round(total - stepBase);
                        if (delta > 0) { stepBase = total; deliverSteps(delta, listenerSession); }
                    } else if (e.sensor.getType() == Sensor.TYPE_STEP_DETECTOR) {
                        deliverSteps(1, listenerSession);
                    }
                }
                @Override public void onAccuracyChanged(Sensor s, int a) { }
            };
        // One sensor only. The detector delivers individual steps promptly;
        // the cumulative counter remains the fallback on other devices.
        sensors.unregisterListener(stepListener);
        Sensor detector = sensors.getDefaultSensor(Sensor.TYPE_STEP_DETECTOR);
        if (detector != null && sensors.registerListener(stepListener, detector, SensorManager.SENSOR_DELAY_NORMAL)) return;
        Sensor counter = sensors.getDefaultSensor(Sensor.TYPE_STEP_COUNTER);
        if (counter != null) {
            stepBase = -1f;
            sensors.registerListener(stepListener, counter, SensorManager.SENSOR_DELAY_NORMAL);
        }
    }

    private void stopSteps(final long session) {
        if (session < stepSessionToken) return;
        stepSessionToken = session;
        stepsWanted = false;
        if (sensors != null && stepListener != null) {
            try { sensors.unregisterListener(stepListener); } catch (Exception e) { /* ignore */ }
        }
    }

    private void stopSteps() { stopSteps(stepSessionToken + 1); }

    private void deliverSteps(final int n, final long session) {
        if (web == null || n <= 0) return;
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                if (web != null && stepsWanted && session == stepSessionToken) {
                    web.evaluateJavascript("try{SofiaSteps.update(" + n + "," + session + ")}catch(e){}", null);
                }
            }
        });
    }

    /** Local compass input for the existing WebGL walking camera. */
    public class HeadingBridge {
        @JavascriptInterface
        public boolean available() {
            SensorManager m = (SensorManager) getSystemService(SENSOR_SERVICE);
            return m != null && (m.getDefaultSensor(Sensor.TYPE_ROTATION_VECTOR) != null ||
                    m.getDefaultSensor(Sensor.TYPE_GEOMAGNETIC_ROTATION_VECTOR) != null);
        }
        @JavascriptInterface
        public long start(final int session) {
            if (session <= 0) return -1;
            long base = android.os.SystemClock.elapsedRealtime();
            runOnUiThread(new Runnable() { public void run() {
                headingSession = session;
                startHeading();
            } });
            return base;
        }
        @JavascriptInterface
        public void stop() { runOnUiThread(new Runnable() { public void run() { stopHeading(); } }); }
    }

    private void startHeading() {
        headingWanted = true;
        if (headingPaused) return;
        headingSince = android.os.SystemClock.elapsedRealtimeNanos();
        if (sensors == null) sensors = (SensorManager) getSystemService(SENSOR_SERVICE);
        if (sensors == null) return;
        Sensor sensor = sensors.getDefaultSensor(Sensor.TYPE_ROTATION_VECTOR);
        if (sensor == null) sensor = sensors.getDefaultSensor(Sensor.TYPE_GEOMAGNETIC_ROTATION_VECTOR);
        if (sensor == null) return;
        if (headingListener == null) {
            headingListener = new SensorEventListener() {
                private final float[] matrix = new float[9];
                @Override public void onSensorChanged(SensorEvent event) {
                    if (!headingWanted || headingPaused || web == null || event.timestamp < headingSince ||
                            event.accuracy <= SensorManager.SENSOR_STATUS_UNRELIABLE) return;
                    long now = android.os.SystemClock.elapsedRealtime();
                    long sample = event.timestamp / 1000000L;
                    if (now - headingSent < 50 || sample > now || now - sample > 500) return;
                    int rotation = getWindowManager().getDefaultDisplay().getRotation();
                    SensorManager.getRotationMatrixFromVector(matrix, event.values);
                    // Android world axes are east, north, up. Look along the
                    // rear camera axis when upright; use screen top when flat.
                    double east = -matrix[2], north = -matrix[5];
                    if (Math.hypot(east, north) < .25) {
                        if (rotation == android.view.Surface.ROTATION_90) { east = -matrix[0]; north = -matrix[3]; }
                        else if (rotation == android.view.Surface.ROTATION_180) { east = -matrix[1]; north = -matrix[4]; }
                        else if (rotation == android.view.Surface.ROTATION_270) { east = matrix[0]; north = matrix[3]; }
                        else { east = matrix[1]; north = matrix[4]; }
                    }
                    if (Math.hypot(east,north) < .1) return;
                    double deg = (Math.toDegrees(Math.atan2(east,north)) + 360.0) % 360.0;
                    if (Double.isNaN(deg) || Double.isInfinite(deg)) return;
                    headingSent = now;
                    String source = event.sensor.getType() == Sensor.TYPE_ROTATION_VECTOR ? "rotation" : "geomagnetic";
                    web.evaluateJavascript("window.SofiaWalk&&window.SofiaWalk.heading({v:1,session:" +
                            headingSession + ",degrees:" + deg + ",source:'" + source + "',sample:" + sample +
                            ",accuracy:" + event.accuracy + ",rotation:" + (rotation * 90) + "})", null);
                }
                @Override public void onAccuracyChanged(Sensor s, int accuracy) { }
            };
        }
        sensors.unregisterListener(headingListener);
        sensors.registerListener(headingListener, sensor, SensorManager.SENSOR_DELAY_GAME);
    }

    private void stopHeading() {
        headingWanted = false;
        if (sensors != null && headingListener != null) sensors.unregisterListener(headingListener);
    }

    /**
     * Location proxy. The web layer asks for a fix and gets streamed
     * updates; nothing leaves the phone.
     */
    public class GeoBridge {
        @JavascriptInterface
        public boolean available() { return true; }

        @JavascriptInterface
        public String status() {
            return hasGeoPerm() ? "granted" : "unknown";
        }

        @JavascriptInterface
        public void ask() { runOnUiThread(new Runnable() { public void run() { startGeo(); } }); }

        @JavascriptInterface
        public void start() { runOnUiThread(new Runnable() { public void run() { startGeo(); } }); }

        @JavascriptInterface
        public void stop() { runOnUiThread(new Runnable() { public void run() { stopGeo(); } }); }
    }

    private boolean hasGeoPerm() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return true;
        return checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
                || checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED;
    }

    private void startGeo() {
        if (!hasGeoPerm()) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                requestPermissions(new String[]{
                        Manifest.permission.ACCESS_FINE_LOCATION,
                        Manifest.permission.ACCESS_COARSE_LOCATION}, GEO_PERM);
            }
            return;
        }
        if (lm == null) lm = (LocationManager) getSystemService(LOCATION_SERVICE);
        if (lm == null) return;
        if (geoListener == null) {
            geoListener = new LocationListener() {
                @Override public void onLocationChanged(Location l) { deliverGeo(l); }
                @Override public void onStatusChanged(String p, int s, Bundle b) { }
                @Override public void onProviderEnabled(String p) { }
                @Override public void onProviderDisabled(String p) { }
            };
        }
        try {
            lm.requestLocationUpdates(LocationManager.GPS_PROVIDER, 4000, 2f, geoListener, getMainLooper());
        } catch (Exception e) { /* no gps on this device */ }
        try {
            lm.requestLocationUpdates(LocationManager.NETWORK_PROVIDER, 8000, 5f, geoListener, getMainLooper());
        } catch (Exception e) { /* no network provider */ }
        try {
            Location last = lm.getLastKnownLocation(LocationManager.GPS_PROVIDER);
            if (last == null) last = lm.getLastKnownLocation(LocationManager.NETWORK_PROVIDER);
            if (last != null) deliverGeo(last);
        } catch (Exception e) { /* ignore */ }
    }

    private void stopGeo() {
        if (lm != null && geoListener != null) {
            try { lm.removeUpdates(geoListener); } catch (Exception e) { /* ignore */ }
        }
    }

    private void deliverGeo(final Location l) {
        if (l == null || web == null) return;
        final String js = "try{SofiaGeo.update(" + l.getLatitude() + "," + l.getLongitude()
                + "," + (l.hasAccuracy() ? l.getAccuracy() : 0) + "," + l.getTime() + ")}catch(e){}";
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                if (web != null) web.evaluateJavascript(js, null);
            }
        });
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] perms, int[] granted) {
        super.onRequestPermissionsResult(code, perms, granted);
        if (code == STEP_PERM) {
            boolean any = false;
            for (int g : granted) if (g == PackageManager.PERMISSION_GRANTED) any = true;
            if (any && stepsWanted) startSteps();
            else if (!any && web != null) {
                web.evaluateJavascript("try{SofiaSteps.stop()}catch(e){}", null);
            }
            return;
        }
        if (code != GEO_PERM) return;
        boolean any = false;
        for (int g : granted) if (g == PackageManager.PERMISSION_GRANTED) any = true;
        if (any) {
            startGeo();
        } else if (web != null) {
            web.evaluateJavascript("try{SofiaGeo.status='denied';SofiaGeo.changed()}catch(e){}", null);
        }
    }

    private String version() {
        try {
            return getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
        } catch (Exception e) {
            return "1";
        }
    }

    /* short, user-visible reasons instead of a stack trace */
    private static String describe(Exception e) {
        if (e instanceof java.net.SocketTimeoutException) return "timeout";
        if (e instanceof java.net.UnknownHostException) return "no dns";
        if (e instanceof java.net.ConnectException) return "no route";
        if (e instanceof javax.net.ssl.SSLException) return "tls";
        String m = e.getMessage();
        return m == null ? e.getClass().getSimpleName() : m;
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        getWindow().setBackgroundDrawableResource(R.color.bg);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            getWindow().getAttributes().layoutInDisplayCutoutMode =
                    WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
        }
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        web = new WebView(this);
        web.setBackgroundColor(Color.parseColor("#140d1c"));
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setVerticalScrollBarEnabled(false);
        web.setHorizontalScrollBarEnabled(false);
        web.setLayerType(View.LAYER_TYPE_HARDWARE, null);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(true);
        s.setAllowContentAccess(true);
        // the landmark .glb meshes are read from assets/ with XHR, which the
        // file scheme needs this for
        s.setAllowFileAccessFromFileURLs(true);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setDisplayZoomControls(false);
        s.setLoadWithOverviewMode(false);
        s.setUseWideViewPort(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setTextZoom(100);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            s.setForceDark(WebSettings.FORCE_DARK_OFF);
        }

        s.setGeolocationEnabled(true);
        web.addJavascriptInterface(weatherBridge, "AndroidWeather");
        web.addJavascriptInterface(new GeoBridge(), "AndroidGeo");
        web.addJavascriptInterface(new StepBridge(), "AndroidSteps");
        web.addJavascriptInterface(new HeadingBridge(), "AndroidHeading");
        web.addJavascriptInterface(tramBridge, "AndroidTrams");
        web.setWebViewClient(new WebViewClient());
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onGeolocationPermissionsShowPrompt(String origin,
                    android.webkit.GeolocationPermissions.Callback cb) {
                cb.invoke(origin, hasGeoPerm(), false);
            }
        });

        setContentView(web);
        web.loadUrl("file:///android_asset/www/index.html");
        goImmersive();
    }

    private void goImmersive() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            WindowInsetsController c = getWindow().getInsetsController();
            if (c != null) {
                c.hide(WindowInsets.Type.statusBars() | WindowInsets.Type.navigationBars());
                c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            }
        } else {
            getWindow().getDecorView().setSystemUiVisibility(
                    View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                            | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                            | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                            | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                            | View.SYSTEM_UI_FLAG_FULLSCREEN
                            | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
        }
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) goImmersive();
    }

    @Override
    public void onBackPressed() {
        if (web == null) {
            super.onBackPressed();
            return;
        }
        web.evaluateJavascript(
                "(window.SofiaNights && window.SofiaNights.handleBack) ? String(SofiaNights.handleBack()) : 'false'",
                new android.webkit.ValueCallback<String>() {
                    @Override
                    public void onReceiveValue(String value) {
                        if (!"\"true\"".equals(value) && !"true".equals(value)) {
                            moveTaskToBack(true);
                        }
                    }
                });
    }

    @Override
    protected void onResume() {
        super.onResume();
        weatherBridge.setPaused(false);
        if (web != null) web.evaluateJavascript("if(window.SofiaWeather)SofiaWeather.resumeNative()", null);
        tramBridge.setPaused(false);
        if (web != null) web.evaluateJavascript("if(typeof SofiaLive!=='undefined')SofiaLive.resumeNative()", null);
        if (stepsWanted) startSteps();
        headingPaused = false;
        if (headingWanted) startHeading();
    }

    @Override
    protected void onPause() {
        headingPaused = true;
        weatherBridge.setPaused(true);
        if (web != null) web.evaluateJavascript("if(window.SofiaWeather)SofiaWeather.pauseNative()", null);
        tramBridge.setPaused(true);
        if (web != null) web.evaluateJavascript("if(typeof SofiaLive!=='undefined')SofiaLive.pauseNative()", null);
        if (sensors != null && headingListener != null) sensors.unregisterListener(headingListener);
        /* the sensor costs battery; the count resumes from where it stopped */
        if (sensors != null && stepListener != null) {
            try { sensors.unregisterListener(stepListener); } catch (Exception e) { /* ignore */ }
        }
        // Invalidate queued UI-thread deliveries. onResume subscribes again
        // with this newer token while preserving the explicit opt-in.
        if (stepsWanted) stepSessionToken++;
        if (web != null) {
            web.evaluateJavascript("window.SofiaNights && SofiaNights.save && SofiaNights.save()", null);
        }
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        stopHeading();
        stopSteps();
        tramBridge.close();
        weatherBridge.close();
        if (web != null) {
            web.loadUrl("about:blank");
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }
}
