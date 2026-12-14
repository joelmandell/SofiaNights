"""Exercise the production bridge on a JVM with an offline, blocking connection."""
from pathlib import Path
import subprocess
import tempfile
src=Path('android/app/src/main/java/bg/sofianights/app/MainActivity.java').read_text()
bridge=src[src.index('    public class TramBridge'):src.index('    /**',src.index('    public class TramBridge'))]
with tempfile.TemporaryDirectory() as work:
    source=Path(work)/'BridgeTest.java'
    source.write_text('''import java.net.*;
import java.util.concurrent.*;
import java.io.*;
public class BridgeTest {
 @interface JavascriptInterface {}
 static class JSONObject {static String quote(String s){return s;}}
 static class android {static class util {static class Base64 {
 static int NO_WRAP=0;static String encodeToString(byte[] b,int flags){return "ok";}
 }}}
 static class Web {void evaluateJavascript(String js,Object arg){if(js.contains("oversized,null,")&&js.contains("oversize feed")){tooLarge.countDown();return;}
 if(js.contains("exact,ok,null")){exact.countDown();return;}
 if(!js.contains("fresh")){unexpected++;return;}delivered.countDown();}}
 Web web=new Web();
 void runOnUiThread(Runnable r){r.run();}
 String version(){return "test";}
 String describe(Exception e){return e.toString();}
 static CountDownLatch started=new CountDownLatch(1),cancelled=new CountDownLatch(1),delivered=new CountDownLatch(1);
 static CountDownLatch tooLarge=new CountDownLatch(1),exact=new CountDownLatch(1);
 static volatile int opened,unexpected;
 static class Mock extends HttpURLConnection {
   final int seq=++opened;
   Mock(URL u){super(u);}
   public boolean usingProxy(){return false;}
   public void connect(){}
   public void disconnect(){if(seq==1)cancelled.countDown();}
   public int getResponseCode()throws IOException {
     if(seq==1){started.countDown();try{check(cancelled);}catch(Exception e){throw new IOException(e);}}
     return 200;
   }
   public InputStream getInputStream(){return new ByteArrayInputStream(new byte[seq==3?4194304:seq==4?4194305:1]);}
 }
 static void check(CountDownLatch l)throws Exception{if(!l.await(5,TimeUnit.SECONDS))throw new AssertionError("timeout");}
 public static void main(String[] args)throws Exception{
   URL.setURLStreamHandlerFactory(protocol->new URLStreamHandler(){protected URLConnection openConnection(URL url){return new Mock(url);}});
   TramBridge b=new BridgeTest().new TramBridge();
   String url="https://gtfs.sofiatraffic.bg/api/v1/vehicle-positions";
   try{
    b.get(url,"old");check(started);
    b.cancel("wrong");
    if(cancelled.getCount()!=1)throw new AssertionError();
    b.setPaused(true);check(cancelled);
    b.get(url,"paused");b.setPaused(false);
    b.get(url,"fresh");b.cancel("old");check(delivered);
    if(opened!=2||unexpected!=0)throw new AssertionError();
    b.get(url,"exact");check(exact);
    b.get(url,"oversized");check(tooLarge);
    if(opened!=4||unexpected!=0)throw new AssertionError();
   }finally{b.close();}
   b.get(url,"closed");
   System.out.println("Native bridge mock cancellation and generation passed");
 }
'''+bridge+'}')
    subprocess.run(['javac',str(source)],check=True,timeout=30)
    subprocess.run(['java','-cp',work,'BridgeTest'],check=True,timeout=15)
