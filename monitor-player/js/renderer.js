/* WebGL2 çizici. Tek canvas; her monitör kendi viewport'unda aynı kaynak dokusunu kendi modeliyle çizer. */
(function () {
  'use strict';
  const VS = `#version 300 es
in vec2 a; out vec2 p; void main(){ p=vec2(a.x,1.-a.y); gl_Position=vec4(a*2.-1.,0.,1.); }`;
  const FS = `#version 300 es
precision highp float; precision highp int;
in vec2 p; out vec4 o;
uniform sampler2D T;
uniform vec4 I, Z;          // görüntünün panel içindeki yeri; yakınlaştırma penceresi
uniform vec2 R;             // sinyal aralığı: çarpan, ofset
uniform int chan, kind, he, view;
uniform vec4 E, Er;         // g, a, b, -          (r: farkın ölçüldüğü referans)
uniform vec2 W, Wr;         // Lw, Lb
uniform int kr; uniform float br;
uniform mat3 H, X, Hr, Xr; uniform vec3 Y, wn;
uniform float refl, abl, scale, hb, hg, dith, amp;
vec3 sig(){
  vec2 q=(p-I.xy)/I.zw;
  if(view!=2 && (q.x<0.||q.y<0.||q.x>1.||q.y>1.)) return vec3(0.);
  vec3 c=clamp(texture(T,Z.xy+q*Z.zw).rgb*R.x+R.y,0.,1.);
  if(chan==1) return vec3(dot(c,vec3(.2126,.7152,.0722)));
  if(chan==2) return c.rrr; if(chan==3) return c.ggg; if(chan==4) return c.bbb;
  return c;
}
vec3 sdec(vec3 v){ return mix(v/12.92,pow((v+.055)/1.055,vec3(2.4)),step(vec3(.04045),v)); }
vec3 senc(vec3 l){ return mix(l*12.92,1.055*pow(max(l,1e-9),vec3(1./2.4))-.055,step(vec3(.0031308),l)); }
vec3 zone(float n){
  if(n<.01) return vec3(.10,.10,.12);  if(n<.05) return vec3(.36,.16,.62);
  if(n<.2)  return vec3(.13,.25,.85);  if(n<1.)  return vec3(.05,.55,.80);
  if(n<5.)  return vec3(.10,.50,.35);  if(n<15.) return vec3(.35,.35,.35);
  if(n<35.) return vec3(.55,.55,.55);  if(n<60.) return vec3(.78,.78,.78);
  if(n<90.) return vec3(.95,.85,.25);  return vec3(.90,.22,.15);
}
// CIEDE2000 (model.js/dE2000 ile aynı)
const float D=.017453292519943295;
vec3 lab(vec3 x){ x/=wn; vec3 f=mix((x*(24389./27.)+16.)/116.,pow(max(x,1e-9),vec3(1./3.)),step(vec3(216./24389.),x)); return vec3(116.*f.y-16.,500.*(f.x-f.y),200.*(f.y-f.z)); }
float hue(float b,float a){ return a==0.&&b==0.?0.:mod(atan(b,a)/D+360.,360.); }
float p7(float c){ float q=c*c*c; return q*q*c; }
float de(vec3 A,vec3 B){
  float c7=p7((length(A.yz)+length(B.yz))*.5),G=.5*(1.-sqrt(c7/(c7+6103515625.))),a1=A.y*(1.+G),a2=B.y*(1.+G);
  float c1=length(vec2(a1,A.z)),c2=length(vec2(a2,B.z)),h1=hue(A.z,a1),h2=hue(B.z,a2),cc=c1*c2,dh=cc==0.?0.:h2-h1;
  if(dh>180.)dh-=360.; else if(dh<-180.)dh+=360.;
  float dH=2.*sqrt(cc)*sin(dh*.5*D),L=(A.x+B.x)*.5,C=(c1+c2)*.5,h=h1+h2;
  if(cc!=0.) h=abs(h1-h2)<=180.?h*.5:h<360.?(h+360.)*.5:(h-360.)*.5;
  float t=1.-.17*cos((h-30.)*D)+.24*cos(2.*h*D)+.32*cos((3.*h+6.)*D)-.2*cos((4.*h-63.)*D),l=(L-50.)*(L-50.),C7=p7(C),e=(h-275.)/25.;
  float RT=-sin(60.*exp(-e*e)*D)*2.*sqrt(C7/(C7+6103515625.)),x=(B.x-A.x)/(1.+.015*l/sqrt(20.+l)),y=(c2-c1)/(1.+.045*C),z=dH/(1.+.015*C*t);
  return sqrt(max(0.,x*x+y*y+z*z+RT*y*z));
}
vec3 heat(float d){
  if(d<1.) return vec3(.11); if(d<2.) return vec3(.29,.17,.09); if(d<4.) return vec3(.54,.27,.07);
  if(d<6.) return vec3(.82,.42,.06); if(d<9.) return vec3(1.,.68,.24); return vec3(1.,.93,.75);
}
vec3 eo(vec3 v,int k,vec4 e,vec2 w){
  if(k==1) return e.y*pow(max(v+e.z,0.),vec3(e.x));
  vec3 f=k==2?sdec(v):pow(v,vec3(e.x)); return (w.x-w.y)*f+w.y;
}
void main(){
  vec3 v=sig();
  if(view==2){ o=vec4(v,1.); return; }
  vec3 L=eo(v,kind,E,W)*abl;
  if(view==1){ o=vec4(zone(dot(Y,L)+refl),1.); return; }
  if(view==3){ o=vec4(heat(de(lab(Xr*eo(v,kr,Er,Wr)*br),lab(X*L/W.x))),1.); return; }
  vec3 x=(H*L+refl)*scale;
  if(amp!=1.){ vec3 r=Hr*eo(v,kr,Er,Wr)*br*W.x*scale; x=r+amp*(x-r); }
  x=clamp((x-hb)/(1.-hb),0.,1.);
  x=he==0?senc(x):pow(x,vec3(hg));
  float n=fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))))-.5;
  o=vec4(x+dith*n/255.*step(.0008,x),1.);
}`;

  // Ham Y'CbCr -> R'G'B' (tarayıcının kendi dönüşümü saptığında). Kroma yatayda luma ile çakışık örneklenir.
  const YVS = `#version 300 es
in vec2 a; out vec2 p; void main(){ p=a; gl_Position=vec4(a*2.-1.,0.,1.); }`;
  const YFS = `#version 300 es
precision highp float; in vec2 p; out vec4 o;
uniform sampler2D A,B,C; uniform vec4 K; uniform vec4 G; uniform float dx; uniform bool nv;
void main(){
  vec2 q=p+vec2(dx,0.);
  float y=texture(A,p).r*G.x+G.y; vec2 c=(nv?texture(B,q).rg:vec2(texture(B,q).r,texture(C,q).r))*G.z+G.w;
  o=vec4(clamp(vec3(y+K.x*c.y, y+K.y*c.x+K.z*c.y, y+K.w*c.x),0.,1.),1.);
}`;
  const YUV = { I420: [2, 2], I422: [2, 1], I444: [1, 1], NV12: [2, 2] };

  class Renderer {
    constructor(canvas) {
      const gl = this.gl = canvas.getContext('webgl2', { alpha: true, antialias: false, powerPreference: 'high-performance' });
      if (!gl) throw new Error('webgl2');
      this.canvas = canvas;
      const build = (v, f) => {
        const pr = gl.createProgram();
        for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) {
          const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h);
          if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(h));
          gl.attachShader(pr, h);
        }
        gl.bindAttribLocation(pr, 0, 'a'); gl.linkProgram(pr); return pr;
      };
      this.p3 = !!(window.matchMedia && matchMedia('(color-gamut: p3)').matches && 'drawingBufferColorSpace' in gl);
      if (this.p3) gl.drawingBufferColorSpace = 'display-p3';
      if ('unpackColorSpace' in gl) gl.unpackColorSpace = 'srgb';
      const pr = this.pr = build(VS, FS); this.build = build; gl.useProgram(pr);
      this.u = new Proxy({}, { get: (c, k) => c[k] !== undefined ? c[k] : (c[k] = gl.getUniformLocation(pr, k)) });
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      this.tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.tex);
      for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.enable(gl.SCISSOR_TEST);
      const w = MP.model.WHITES.D65; gl.uniform3f(this.u.wn, w[0] / w[1], 1, (1 - w[0] - w[1]) / w[1]);
      this.fbo = {}; this.size = [16, 9]; this.max = gl.getParameter(gl.MAX_TEXTURE_SIZE);
    }
    upload(src, w, h) {
      const gl = this.gl;
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, src);
      this.size = [w, h]; this.mipped = false; this.yown = false;
    }
    static canYUV(f) { return !!YUV[f.format] && (!f.colorSpace.matrix || f.colorSpace.matrix === 'bt709'); }
    /* f: VideoFrame, d: f.copyTo() verisi, L: düzlem yerleşimi. Sonuç ana dokuya yazılır. */
    uploadYUV(f, d, L) {
      const gl = this.gl, [sx, sy] = YUV[f.format], nv = f.format === 'NV12', w = f.visibleRect.width, h = f.visibleRect.height;
      if (!this.yp) {
        this.yp = this.build(YVS, YFS); this.yt = [0, 1, 2].map(i => {
          const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE1 + i); gl.bindTexture(gl.TEXTURE_2D, t);
          for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
          return t;
        });
        this.yf = gl.createFramebuffer(); gl.useProgram(this.yp);
        this.yu = Object.fromEntries(['A', 'B', 'C', 'K', 'G', 'dx', 'nv'].map(k => [k, gl.getUniformLocation(this.yp, k)]));
        gl.uniform1i(this.yu.A, 1); gl.uniform1i(this.yu.B, 2); gl.uniform1i(this.yu.C, 3);
      }
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      L.forEach((l, i) => {
        const n = i && nv ? 2 : 1, cw = i ? Math.ceil(w / sx) : w, ch = i ? Math.ceil(h / sy) : h;
        gl.activeTexture(gl.TEXTURE1 + i); gl.pixelStorei(gl.UNPACK_ROW_LENGTH, l.stride / n);
        gl.texImage2D(gl.TEXTURE_2D, 0, n === 2 ? gl.RG8 : gl.R8, cw, ch, 0, n === 2 ? gl.RG : gl.RED, gl.UNSIGNED_BYTE, d.subarray(l.offset));
      });
      gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.activeTexture(gl.TEXTURE0);
      if (this.size[0] !== w || this.size[1] !== h || !this.yown) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      this.size = [w, h]; this.mipped = false; this.yown = true;
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.yf); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.tex, 0);
      gl.viewport(0, 0, w, h); gl.scissor(0, 0, w, h); gl.useProgram(this.yp);
      const full = f.colorSpace.fullRange, u = this.yu;
      gl.uniform4f(u.K, 1.5748, -.187324, -.468124, 1.8556);
      gl.uniform4f(u.G, full ? 1 : 255 / 219, full ? 0 : -16 / 219, full ? 1 : 255 / 224, full ? -128 / 255 : -128 / 224);
      gl.uniform1f(u.dx, sx === 2 ? .5 / w : 0); gl.uniform1i(u.nv, nv ? 1 : 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.useProgram(this.pr); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    filter(drawW) {           // küçültme 2 katı geçince mipmap
      const gl = this.gl, need = this.size[0] / drawW > 2;
      if (need && !this.mipped) { gl.generateMipmap(gl.TEXTURE_2D); this.mipped = true; }
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, need ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    }
    clear() {
      const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.scissor(0, 0, this.canvas.width, this.canvas.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    }
    /* rect: canvas piksel, üstten. clip: [x0,x1] 0..1, bölmeli karşılaştırma için */
    draw(rect, img, zoom, range, chan, view, s, clip, dither) {
      const gl = this.gl, u = this.u, [x, y, w, h] = rect, Y0 = this.canvas.height - y - h;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(x, Y0, w, h);
      const c = clip || [0, 1], cx = Math.round(x + w * c[0]);
      gl.scissor(cx, Y0, Math.max(0, Math.round(x + w * c[1]) - cx), h);
      this.filter(w * img[2] / zoom[2]);
      gl.uniform4fv(u.I, img); gl.uniform4fv(u.Z, zoom); gl.uniform2fv(u.R, range);
      gl.uniform1i(u.chan, chan); gl.uniform1i(u.view, view); this.model(s);
      gl.uniform1f(u.dith, dither === false ? 0 : 1);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    model(s) {
      const gl = this.gl, u = this.u;
      gl.uniform1i(u.kind, s.e.kind); gl.uniform4f(u.E, s.e.g, s.e.a, s.e.b, 0); gl.uniform2f(u.W, s.Lw, s.Lb);
      gl.uniformMatrix3fv(u.H, true, s.H.flat()); gl.uniform3fv(u.Y, s.Y);
      gl.uniformMatrix3fv(u.X, true, s.X.flat()); gl.uniformMatrix3fv(u.Hr, true, s.Hr.flat()); gl.uniform1f(u.amp, s.amp);
      const b = s.b; gl.uniform1i(u.kr, b.e.kind); gl.uniform4f(u.Er, b.e.g, b.e.a, b.e.b, 0); gl.uniform2f(u.Wr, b.e.Lw, b.e.Lb); gl.uniform1f(u.br, b.k); gl.uniformMatrix3fv(u.Xr, true, b.X.flat());
      gl.uniform1f(u.refl, s.refl); gl.uniform1f(u.abl, s.abl); gl.uniform1f(u.scale, s.scale); gl.uniform1f(u.hb, s.hb);
      gl.uniform1i(u.he, s.hostEotf === 'srgb' ? 0 : 1); gl.uniform1f(u.hg, 1 / (parseFloat(s.hostEotf) || 2.2));
    }
    /* Kaynak sinyalini (modelden önce) okur: scope'lar w×h, ölçer 1×1 */
    signal(w, h, region, range) {
      const gl = this.gl, u = this.u, k = w + 'x' + h;
      if (!this.fbo[k]) {
        const f = gl.createFramebuffer(), r = gl.createRenderbuffer();
        gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorage(gl.RENDERBUFFER, gl.RGBA8, w, h);
        gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, r);
        this.fbo[k] = { f, d: new Uint8Array(w * h * 4) };
      }
      const { f, d } = this.fbo[k];
      gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.viewport(0, 0, w, h); gl.scissor(0, 0, w, h);
      if (w > 1) this.filter(w / region[2]); else gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.uniform4f(u.I, 0, 0, 1, 1); gl.uniform4fv(u.Z, region); gl.uniform2fv(u.R, range);
      gl.uniform1i(u.chan, 0); gl.uniform1i(u.view, 2);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, d);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      return d;               // satırlar alttan üste
    }
  }
  (window.MP = window.MP || {}).Renderer = Renderer;
})();
