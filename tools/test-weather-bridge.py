"""Exercise the actual Java bridge on a JVM against a controlled connection."""
from pathlib import Path
import json
import subprocess
import tempfile

root = Path(__file__).resolve().parents[1]
src = (root/'android/app/src/main/java/bg/sofianights/app/MainActivity.java').read_text()
start = src.index('    public class WeatherBridge')
bridge = src[start:src.index('    /**', start)]
js = '''global.window={};
require('./game/js/weather.js');
const weather=window.SofiaWeather;
console.log(JSON.stringify({url:weather.URL,timeout:weather.TIMEOUT,callback:'w'+weather.requestNonce+'-1'}));'''
config = json.loads(subprocess.check_output(['node', '-e', js], cwd=root))
fixture = '''
import java.io.*;
import java.net.*;
import java.util.concurrent.*;
public class WeatherTest {
 @interface JavascriptInterface {}
 static class JSONObject {static String quote(String s){return s;}}
 static class Web {
   BlockingQueue<String> calls = new LinkedBlockingQueue<>();
   void evaluateJavascript(String js,Object arg){calls.add(js);}
   void expect(String token) throws Exception {
     String value=calls.poll(4,TimeUnit.SECONDS);
     if(value==null||!value.contains(token))throw new AssertionError(token);
   }
 }
 Web web=new Web();
 void runOnUiThread(Runnable task){task.run();}
 String describe(Exception e){return e.getMessage();}
 String version(){return "test";}
 static volatile int opened;
 static final CountDownLatch[] starts={new CountDownLatch(1),new CountDownLatch(1)};
 static final CountDownLatch[] stops={new CountDownLatch(1),new CountDownLatch(1)};
 static class Mock extends HttpURLConnection {
   final int seq=opened++;
   Mock(URL url){super(url);}
   public void connect(){}
   public void disconnect(){if(seq<2)stops[seq].countDown();}
   public boolean usingProxy(){return false;}
   public int getResponseCode()throws IOException {
     if(getInstanceFollowRedirects()||getUseCaches()||getReadTimeout()<=0||getConnectTimeout()<=0)
       throw new AssertionError("connection policy");
     if(seq<2){
       starts[seq].countDown();
       try{await(stops[seq]);}catch(Exception e){throw new IOException(e);}
     }
     return seq==2?302:200;
   }
   public int getContentLength(){return seq==3?131073:-1;}
   public InputStream getInputStream(){
     if(seq==2||seq==3)throw new AssertionError("unexpected body read");
     return new ByteArrayInputStream(new byte[seq==4?131073:seq==5?131072:1]);
   }
 }
 static void await(CountDownLatch latch)throws Exception{
   if(!latch.await(4,TimeUnit.SECONDS))throw new AssertionError("timeout");
 }
 public static void main(String[] args)throws Exception{
   URL.setURLStreamHandlerFactory(protocol->new URLStreamHandler(){
     protected URLConnection openConnection(URL url){return new Mock(url);}
   });
   WeatherTest host=new WeatherTest();
   WeatherBridge bridge=host.new WeatherBridge();
   String url=args[0],cb=args[2];
   if(WeatherBridge.TIMEOUT_MS!=Integer.parseInt(args[1]))throw new AssertionError("deadlines do not match");
   try {
     bridge.get(url,"bad callback!");
     bridge.get(url+"&latitude=0","wbad");host.web.expect("wbad,null,weather endpoint not allowed");
     bridge.get(url,cb);await(starts[0]);
     bridge.cancel("wrong");
     if(stops[0].getCount()!=1)throw new AssertionError("wrong id cancelled request");
     bridge.setPaused(true);await(stops[0]);
     bridge.get(url,"wpaused");bridge.setPaused(false);
     bridge.get(url,"wslow");await(starts[1]);
     // Trigger the armed deadline while getResponseCode() is blocked.
     ((Runnable)bridge.active.deadline).run();
     host.web.expect("wslow,null,timeout");await(stops[1]);
     bridge.get(url,"wredirect");host.web.expect("wredirect,null,http 302");
     bridge.get(url,"wheader");host.web.expect("wheader,null,oversize weather");
     bridge.get(url,"wstream");host.web.expect("wstream,null,oversize weather");
     bridge.get(url,"wexact");host.web.expect("wexact,"+new String(new char[131072])+",null");
     if(opened!=6||!host.web.calls.isEmpty())throw new AssertionError("unexpected delivery");
   } finally {bridge.close();}
   bridge.get(url,"wclosed");
 }
'''
with tempfile.TemporaryDirectory() as work:
    source = Path(work)/'WeatherTest.java'
    source.write_text(fixture+bridge+'}')
    subprocess.run(['javac', str(source)], check=True, timeout=30)
    subprocess.run(['java', '-cp', work, 'WeatherTest', config['url'], str(config['timeout']),
                    config['callback']], check=True, timeout=20)
print('Native weather endpoint, redirects, callback generation, pause, deadline and byte cap passed.')
