using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.Linq;
using P=System.Drawing.PointF;
public class Hud {
static Graphics g;
static Color C(string s,int a=255){return Color.FromArgb(a,ColorTranslator.FromHtml("#"+s));}
static P[] pts(params float[] xy){return Enumerable.Range(0,xy.Length/2).Select(i=>new P(xy[2*i],xy[2*i+1])).ToArray();}
static P[] flip(P[] p,bool right){return right?p.Reverse().Select(a=>new P(2000-a.X,a.Y)).ToArray():p;}
static P[] inset(P[] a,float d){
 int n=a.Length; P[] b=new P[n],v=new P[n];
 for(int i=0;i<n;i++){var x=a[i];var y=a[(i+1)%n];double t=Math.Atan2(y.Y-x.Y,y.X-x.X); v[i]=new P(-(float)Math.Sin(t),(float)Math.Cos(t));}
 for(int i=0;i<n;i++){var x=v[(i+n-1)%n];var y=v[i];float k=d/(1+x.X*y.X+x.Y*y.Y); b[i]=new P(a[i].X+k*(x.X+y.X),a[i].Y+k*(x.Y+y.Y));}
 return b;
}
static void fill(P[] p,string c,int a=255){using(var b=new SolidBrush(C(c,a)))g.FillPolygon(b,p);}
static void edge(P[] p,string c,float w=1,int a=255){using(var pen=new Pen(C(c,a),w)){pen.LineJoin=LineJoin.Bevel;g.DrawPolygon(pen,p);}}
static void line(float x,float y,float u,float v,string c,float w=1,int a=255){using(var pen=new Pen(C(c,a),w))g.DrawLine(pen,x,y,u,v);}
static void grad(P[] p,string top,string bottom){
 float y=p.Min(i=>i.Y)-1, h=p.Max(i=>i.Y)+1;
 using(var b=new LinearGradientBrush(new P(0,y),new P(0,h),C(top),C(bottom)))g.FillPolygon(b,p);
}
static void glow(float x,float y,float w,float h,string c,int a){
 using(var path=new GraphicsPath()){path.AddEllipse(x-w,y-h,2*w,2*h);using(var b=new PathGradientBrush(path)){b.CenterColor=C(c,a);b.SurroundColors=new[]{C(c,0)};g.FillPath(b,path);}}}
static void dot(float x,float y,float r,string c,int a=255){using(var b=new SolidBrush(C(c,a)))g.FillEllipse(b,x-r,y-r,2*r,2*r);}
static void text(string t,float x,float y,float h,string col,bool mono=false){
 using(var f=new Font(mono?"Consolas":"Bahnschrift",h,FontStyle.Bold,GraphicsUnit.Pixel))
 using(var b=new SolidBrush(C(col)))
 using(var fmt=new StringFormat()){fmt.Alignment=StringAlignment.Center;fmt.LineAlignment=StringAlignment.Center;g.DrawString(t,f,b,x,y,fmt);}
}
static P cross(float u,float c){float x=(u-.4f*c)/.964f;return new P(x,c-.09f*x);}
static P bot(float u){return new P(u-132,330);}
static P[] notch(P[] p,float r){
 P[] o=new P[2*p.Length];for(int i=0;i<p.Length;i++){
 for(int j=0;j<2;j++){P z=p[i],q=p[(i+p.Length+j*2-1)%p.Length];double t=Math.Atan2(q.Y-z.Y,q.X-z.X);
 o[i*2+j]=new P(z.X+r*(float)Math.Cos(t),z.Y+r*(float)Math.Sin(t));}}return o;}
static void plate(P[] p){
 grad(p,"678397","233847");edge(p,"091119",4);edge(inset(p,2),"adc5cd",1.5f,190);
 grad(inset(p,4),"364e60","152531");edge(inset(p,6),"0e1d28",2);fill(inset(p,9),"071018");
}
static void wing(bool right){
 P[] tab=flip(pts(468,66,771,39,748,95,422,124),right);
 grad(tab,"294756","0d202a");edge(tab,"668ea1",2.5f);
 var saved=g.Save();
 g.TranslateTransform(right?1410:590,76);g.RotateTransform(right?5.14f:-5.14f);
 string color=right?"ffca73":"77ffe2";
 text(right?"THR":"AP",-46,0,19,color);text(right?"100%":"1450",20,-1,29,"ecffff",true);
 for(int i=0;i<4;i++){float x=(right?85:-108)+i*7;line(x,6,x+5,-6,color,3,180-i*24);}
 g.Restore(saved);
}
static void segments(bool right){
 string[] a=right?new[]{"fa542a","ff7026","ff8c25","ffa12b","ffc644","ffe588"}:new[]{"218ce1","18b8eb","17d4db","29e4c4","4aeba3","8ffa95"};
 string[] b=right?new[]{"cf331b","e44515","e96815","ef8517","f4a920","ffce53"}:new[]{"1655ad","0b85be","0aa4b6","12b49c","21c087","43de76"};
 for(int i=0;i<6;i++){
 // Add 3 px per internal edge perpendicular to x + .4y = u.
 float pad=3*(float)Math.Sqrt(1.16);
 float u=192+i*88+(i>0?pad:0), v=192+(i+1)*88-(i<5?pad:0);
 P[] p=new[]{cross(u,151),cross(v,151),i<3?bot(v):cross(v,251),i<3?bot(u):cross(u,251)};
 p=flip(p,right);
 var z=inset(p,5);
 grad(z,a[i],b[i]);edge(inset(z,1),"ffffff",2,92);
 edge(inset(z,4),"031322",1,36);
 var save=g.Save();using(var path=new GraphicsPath()){path.AddPolygon(z);g.SetClip(path);
 for(float y=70;y<330;y+=4)line(0,y,2000,y,"041222",.75f,24);
 float x=z.Average(q=>q.X), top=z.Min(q=>q.Y);glow(x,top,98,68,"ffffff",58);
 }g.Restore(save);
 }
}
static void radar(float yb){
 foreach(bool right in new[]{false,true}){
  // Match the gauge axis and continue its lower edge to the weapon divider.
  var frame=flip(new[]{new P(754,40),new P(774,40),new P(717,yb-5),cross(725.4f,246),cross(725.4f,146)},right);
  grad(frame,"475f70","192936");edge(frame,"0a1721",2);edge(inset(frame,2),"85abc0",1,100);
  for(int i=0;i<4;i++){
   float yy=102+i*13, w=36-i*2, lx=757-.4f*yy-w/2;
   var vent=flip(pts(lx,yy,lx+w,yy-.09f*w,lx+w-2.4f,yy+6-.09f*w,lx-2.4f,yy+6),right);
   grad(vent,"030f18","162432");
   line(vent[2].X,vent[2].Y+1,vent[3].X,vent[3].Y+1,"7495a6",1.3f,165);
  }
 }
 float x0=710+.4f*(yb-35);
 var shape=pts(x0,35,2000-x0,35,1290,yb,710,yb);
 var screen=inset(shape,6);
 grad(screen,"295664","112632");edge(screen,"8cabb8",2);
 screen=inset(screen,6);grad(screen,"082a31","02131c");edge(screen,"51b8b6",2);
 float x=1000,y=113,rx=166,ry=44;
 var save=g.Save();using(var path=new GraphicsPath()){path.AddPolygon(screen);g.SetClip(path);}
 glow(x,y,240,111,"14a78a",44);
 for(int i=-12;i<=12;i++)line(x+25*i,40,x+25*i,190,"4ecbbb",.8f,42);
 for(int i=-4;i<=4;i++)line(680,y+16*i,1320,y+16*i,"4ecbbb",.8f,42);
 for(int i=1;i<=3;i++){float w=i*rx/3,h=i*ry/3;using(var pen=new Pen(C("48dac4",i==3?180:112),i==3?1.7f:1.3f))g.DrawEllipse(pen,x-w,y-h,2*w,2*h);}
 line(826,y,1174,y,"6ff4d9",1,130);line(x,69,x,157,"6ff4d9",1,150);
 for(int i=0;i<72;i++){double t=i*Math.PI/36;float dx=rx*(float)Math.Cos(t),dy=ry*(float)Math.Sin(t),k=i%3==0?.925f:.96f;line(x+dx,y+dy,x+dx*k,y+dy*k,"75e1ce",1.3f,176);}
 for(int i=0;i<48;i++){double t=(-82+i)*Math.PI/180;fill(pts(x,y,x+rx*(float)Math.Cos(t),y+ry*(float)Math.Sin(t),x+rx*(float)Math.Cos(t+.021),y+ry*(float)Math.Sin(t+.021)),"3affbc",i*2);}
 line(x,y,x+136,y-25,"78ffcd",1.8f);
 for(int i=0;i<6;i++){
 float xx=new float[]{907,947,1048,1083,1009,969}[i],yy=new float[]{100,135,96,124,85,115}[i];string c=i==4?"ffda61":i==1||i==5?"60fcd1":"ff566c";
 glow(xx,yy,15,15,c,114);dot(xx,yy,i==4?6:4.5f,c);dot(xx-1,yy-1,2,"ffffff",88);}
 fill(pts(1000,104,1007,119,1000,116,993,119),"efffff");
 g.Restore(save);
 text("N",1000,60,15,"c0fff2",true);text("S",1000,166,15,"c0fff2",true);
 text("W",813,113,17,"97e8de",true);text("E",1187,113,17,"97e8de",true);

}
static void slot(int i,P[] p,string asset,string key,string ammo){
 bool active=i==0;
 p=notch(inset(p,5),10);
 grad(p,active?"244b5b":"233645",active?"0b2836":"0c1925");
 string ink=active?"94ffff":"aecad9";
 if(active){edge(p,"3dfff6",9,36);edge(p,"3dfff6",5,84);}
 edge(inset(p,1.5f),active?"83fcff":"58778b",active?3:2);
 edge(inset(p,5),"03141d",1.5f,120);
 float mid=(p.Min(v=>v.X)+p.Max(v=>v.X))*.5f+(i==0?14:i==3?-14:0);
 float y= i==0||i==3?260:249;
 if(active)glow(mid,y,135,50,"3be9ff",42);
 float l=mid-105;
 var k=notch(pts(l-17,y-16,l+17,y-16,l+17,y+16,l-17,y+16),5);
 fill(k,active?"9efbff":"101c27");edge(k,ink,1.5f);
 if(key=="R"){
 var mouse=notch(pts(l-7,y-10,l+7,y-10,l+7,y+10,l-7,y+10),4);
 edge(mouse,ink,1.6f);fill(pts(l+1,y-10,l+3,y-10,l+7,y-6,l+7,y-1,l+1,y-1),"afffff");
 line(l-7,y-1,l+7,y-1,ink,1);line(l,y-10,l,y-1,ink,1);
 }else text(key,l,y,21,active?"0b2230":ink,true);
 text(ammo,mid+108,y,ammo=="∞"?33:23,active?"edffff":ink,true);
 using(var im=new Bitmap("assets/ui/hud_weapons/"+asset+".png")){
 float f=Math.Min(162f/im.Width,79f/im.Height);
 g.DrawImage(im,mid-im.Width*f*.5f,y-im.Height*f*.5f,im.Width*f,im.Height*f);}
 float start=mid-122;
 line(start,308,start+244,308,"324b60",6);
 line(start,308,start+244*(i==0?.83f:i==2?.67f:1),308,active?"83ffff":"81b4c8",6);
}
public static void Render(){
 using(var b=new Bitmap(6000,1140,PixelFormat.Format32bppPArgb)){
 g=Graphics.FromImage(b);g.ScaleTransform(3,3);g.SmoothingMode=SmoothingMode.AntiAlias;g.InterpolationMode=InterpolationMode.HighQualityBicubic;g.TextRenderingHint=System.Drawing.Text.TextRenderingHint.AntiAliasGridFit;
 P s=cross(720,151), t=new P(710,187.1f);
 wing(false);wing(true);
 var left=new[]{bot(192),cross(192,151),s,new P(754,40)};
 var outline=left.Concat(flip(left,true)).ToArray();
 plate(inset(outline,-10));
 segments(false);segments(true);
 radar(t.Y);
 var outer=new[]{cross(456,251),t,new P(t.X,330),bot(456)};
 var center=pts(t.X,t.Y,1000,t.Y,1000,330,t.X,330);
 slot(0,outer,"beam_rifle","1","10");slot(1,center,"beam_saber","2","∞");slot(2,flip(center,true),"bazooka","3","04");slot(3,flip(outer,true),"vulcan","R","∞");
 g.Dispose();b.Save("preview/HUD-v4-3x.png",ImageFormat.Png);
 using(var detail=b.Clone(new Rectangle(1260,54,1560,714),PixelFormat.Format32bppPArgb)){
 detail.Save("preview/HUD-v4-detail.png",ImageFormat.Png);}
 using(var small=new Bitmap(2000,380)){
 using(var q=Graphics.FromImage(small)){q.InterpolationMode=InterpolationMode.HighQualityBicubic;q.PixelOffsetMode=PixelOffsetMode.HighQuality;q.DrawImage(b,0,0,2000,380);}
 small.Save("preview/HUD-v4.png",ImageFormat.Png);}
 }}
}
