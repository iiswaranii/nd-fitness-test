/**
 * The shine on a live card, drawn by the phone's graphics chip in one see-through layer: foil that turns through
 * soft colours, fine glitter that catches the light grain by grain, and a moving reflection. `foil` is a picture
 * of the parts that are printed in foil (the number, the stitches, the route…), so the shine belongs to the design.
 */
const VS = 'attribute vec2 a;varying vec2 v;void main(){v=a*.5+.5;gl_Position=vec4(a,0.,1.);}';
const FS = `precision highp float;varying vec2 v;uniform sampler2D m;uniform vec2 r,t;uniform float k,px;
float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
vec3 hue(float x){return .5+.5*cos(6.2832*(x+vec3(0.,.33,.67)));}
float grain(vec2 uv,float n,float sharp){vec2 g=uv*n,i=floor(g),f=fract(g)-.5;float a=h(i),b=h(i+7.7);vec2 o=(vec2(h(i+3.1),h(i+9.2))-.5)*.5;
 float face=cos(6.2832*(a+t.x*(.55+b)+t.y*(.9-b)));float d=length(f-o);return smoothstep(.34,.05,d)*pow(max(face,0.),sharp)*step(.35,b);}
void main(){vec2 uv=vec2(v.x,1.-v.y);float mk=texture2D(m,uv).r;vec2 q=uv*vec2(1.,r.y/r.x);
 float u=q.x*.78+q.y*.62;float ph=u*1.5+t.x*.75-t.y*.55;
 float band=pow(.5+.5*cos(6.2832*(u*.85-t.x*.62+t.y*.42)),2.5);
 float tiltAmt=clamp(length(t)*1.4,0.,1.);
 vec3 c=mix(vec3(1.),hue(ph),.72)*mk*band*(.2+.24*tiltAmt);
 float gl=grain(q,95.,26.)+.8*grain(q+3.3,52.,48.);
 c+=mix(vec3(1.),hue(ph*1.7+.2),.5)*gl*(.16+.84*mk)*(.35+.65*band)*.95;
 float line=u-(.72+t.x*1.15-t.y*.75);c+=vec3(1.,.985,.95)*(exp(-line*line*60.)*.13+exp(-line*line*900.)*.1);
 vec2 e=q-vec2(.5+t.x*.6,.7*r.y/r.x*.72-t.y*.6);c+=vec3(1.)*exp(-dot(e,e)*3.6)*.1;
 c*=k;float a=clamp(max(c.r,max(c.g,c.b)),0.,1.);gl_FragColor=vec4(min(c,vec3(a)),a);}`;

export type Shine = { draw: (tx: number, ty: number, k: number) => void; stop: () => void };
export async function startShine(cv: HTMLCanvasElement, foil: string): Promise<Shine | null> {
  const w = cv.clientWidth, h = cv.clientHeight, d = Math.min(2, devicePixelRatio || 1); if (!w) return null;
  // Load the foil picture first, so the first drawn frame is complete.
  const img = new Image(); img.src = foil; try { await img.decode(); } catch { return null; }
  cv.width = Math.round(w * d); cv.height = Math.round(h * d);
  const g = cv.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'low-power' }); if (!g) return null;
  const sh = (type: number, src: string) => { const s = g.createShader(type)!; g.shaderSource(s, src); g.compileShader(s); return s; };
  const p = g.createProgram()!; g.attachShader(p, sh(g.VERTEX_SHADER, VS)); g.attachShader(p, sh(g.FRAGMENT_SHADER, FS)); g.linkProgram(p);
  if (!g.getProgramParameter(p, g.LINK_STATUS)) return null;
  g.useProgram(p);
  g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW); g.enableVertexAttribArray(0); g.bindAttribLocation(p, 0, 'a'); const at = g.getAttribLocation(p, 'a'); g.enableVertexAttribArray(at); g.vertexAttribPointer(at, 2, g.FLOAT, false, 0, 0);
  const c2 = document.createElement('canvas'); c2.width = 512; c2.height = 716; const x = c2.getContext('2d')!; x.fillStyle = '#000'; x.fillRect(0, 0, 512, 716); x.drawImage(img, 0, 0, 512, 716);
  g.bindTexture(g.TEXTURE_2D, g.createTexture()); g.texImage2D(g.TEXTURE_2D, 0, g.RGB, g.RGB, g.UNSIGNED_BYTE, c2);
  for (const [k, v] of [[g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE], [g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR]]) g.texParameteri(g.TEXTURE_2D, k, v);
  g.viewport(0, 0, cv.width, cv.height); g.uniform2f(g.getUniformLocation(p, 'r'), cv.width, cv.height);
  const ut = g.getUniformLocation(p, 't'), uk = g.getUniformLocation(p, 'k');
  return {
    draw: (tx, ty, k) => { g.uniform2f(ut, tx, ty); g.uniform1f(uk, k); g.drawArrays(g.TRIANGLES, 0, 3); },
    stop: () => { g.getExtension('WEBGL_lose_context')?.loseContext(); },
  };
}
