// Aspecto de la cerámica y los pilares con la cámara dentro del vestíbulo. `uSala` vale 0 fuera (nada cambia) y 1 dentro.
import { VIDRIO } from './forma.js';

export const xVidrio = z => { let i = 1; while (i < VIDRIO.length - 1 && z > VIDRIO[i][1]) i++; const [a, b] = VIDRIO[i - 1], [c, d] = VIDRIO[i], t = Math.min(1, Math.max(0, (z - b) / (d - b))); return a + (c - a) * t; };
// Uniforme compartido: el del módulo de luz si existe; si no, uno propio según la posición de la cámara
export function sala(ctx) {
  if (ctx.u.dentro) return { u: ctx.u.dentro, actualizar() {} };
  const u = { value: 0 };
  return { u, actualizar() { const c = ctx.camara.position, d = c.z > VIDRIO[0][1] && c.z < 57 && c.y < 17 ? c.x - xVidrio(c.z) : 0, t = d > 30 ? 0 : Math.min(1, Math.max(0, d / 1.5)); u.value = t * t * (3 - 2 * t); } };
}

const COMUN = /* glsl */`
  uniform float uSala;
  float azS(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
  float ruS(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(azS(i),azS(i+vec2(1,0)),f.x),mix(azS(i+vec2(0,1)),azS(i+vec2(1,1)),f.x),f.y); }
  // Pieza de cerámica: tono y azar; los claros se concentran donde hay mancha de sol
  vec4 piezaS(vec2 id, float m){
    float a=azS(id), b=azS(id+37.), c=azS(id+91.);
    vec3 t=a<.36?vec3(.008,.044,.100):a<.72?vec3(.014,.084,.160):a<.92?vec3(.034,.130,.215):vec3(.080,.140,.180);
    if(fract(a*53.7+b)<.02+.20*m) t=b<.6?vec3(.40,.34,.23):vec3(.38,.42,.41);
    return vec4(t*(.72+.55*c),c);
  }
  // reparte tres valores entre día, atardecer y noche
  vec3 segunLuz(vec3 d, vec3 t, vec3 n){ return mix(mix(d,t,smoothstep(.08,.55,uNoche)),n,smoothstep(.62,1.,uNoche)); }`;
const meter = (s, u, codigo) => {
  s.uniforms.uSala = u;
  s.fragmentShader = s.fragmentShader.replace('void main() {', COMUN + '\nvoid main() {').replace('#include <opaque_fragment>', `if(uSala>.001){ ${codigo} }\n#include <opaque_fragment>`);
};

// Rombos vidriados: tono, inclinación y brillo de cada pieza; reflejan el suelo, el muelle al sol y el agua
export function ceramicaDentro(s, u) {
  meter(s, u, /* glsl */`
    vec2 t=vMapUv*vec2(64.,40.), r=vec2(t.x+t.y,t.x-t.y)*.5, id=floor(r+.5), e=r-id, an=max(fwidth(r)*1.6,vec2(1e-4)), px2=min(an,vec2(1.));
    float px=max(an.x,an.y), fino=1.-smoothstep(.7,1.8,px);
    // Manchas anchas de sol rebotado del suelo y del agua: aquí se agrupan también las piezas claras
    vec2 w=vMundo.xz; float mancha=smoothstep(.54,.76,ruS(w*vec2(.10,.17)+3.)*.65+ruS(w*vec2(.31,.42)+17.)*.35);
    // Filtro de caja del tamaño del píxel entre cada rombo y sus vecinos: sin escalera en los bordes
    vec2 lado=vec2(e.x<0.?-1.:1.,e.y<0.?-1.:1.), k=clamp((abs(e)-.5)/px2+.5,0.,.5);
    vec4 p0=piezaS(id,mancha);
    if(k.x>0.) p0=mix(p0,piezaS(id+vec2(lado.x,0.),mancha),k.x);
    if(k.y>0.){ vec4 p1=piezaS(id+vec2(0.,lado.y),mancha); if(k.x>0.) p1=mix(p1,piezaS(id+lado,mancha),k.x); p0=mix(p0,p1,k.y); }
    float c=p0.w, b=1.-c;
    vec3 tono=mix(mix(vec3(.030,.082,.125),vec3(.085,.125,.145),mancha),p0.rgb,fino);
    vec3 V=normalize(cameraPosition-vMundo), N=inverseTransformDirection(normal,viewMatrix); if(dot(N,V)<0.) N=-N;
    vec3 Np=normalize(N+vec3(b-.5,0.,c-.5)*.16*fino+vec3(ruS(vMundo.xz*7.)-.5,0.,ruS(vMundo.zx*7.+9.)-.5)*.10*fino);
    float d=max(vMundo.x-(-39.6+.0098*(vMundo.z+14.)*(vMundo.z+14.)),0.), cerca=exp(-d/14.);
    vec3 rebote=segunLuz(vec3(.66,.70,.74),vec3(.66,.64,.68),vec3(.58,.56,.52))*mix(.62,1.2,cerca)*(.86+.9*N.z);
    vec3 col=tono*rebote;
    // Lo que refleja cada pieza: el rayo baja y cae en el terrazo, en el muelle o en el agua
    vec3 R=reflect(-V,Np); float F=.05+.95*pow(1.-max(dot(Np,V),0.),5.);
    vec3 H=vMundo+R*min((vMundo.y-2.)/max(-R.y,.02),90.); float fuera=smoothstep(2.,-2.,H.x-(-39.6+.0098*(H.z+14.)*(H.z+14.))), agua=smoothstep(-54.,-60.,H.x);
    vec3 suelo=segunLuz(vec3(.17,.20,.24),vec3(.22,.20,.21),vec3(.20,.19,.19));
    vec3 muelle=mix(segunLuz(vec3(.50,.55,.60),vec3(.28,.26,.32),vec3(.07,.09,.13)),segunLuz(vec3(.32,.52,.72),vec3(.52,.42,.50),vec3(.13,.18,.27)),agua);
    col+=mix(suelo,muelle,fuera)*F*(.55+.9*b);
    // Sol rebotado, roto pieza a pieza
    float m=mancha*mix(.45,1.,cerca);
    float brillo=mix(.35,pow(c,2.2)*1.5,fino)*(.55+.9*ruS(vMundo.xz*9.+b*20.));
    col+=(tono*2.2+vec3(.15,.105,.055))*m*brillo*segunLuz(vec3(2.6,1.80,.98),vec3(1.5,.85,.50),vec3(.75,.50,.27));
    // Junta de mortero filtrada
    vec2 jun=clamp((abs(e)-.5+.020)/an+.5,0.,1.)*min(vec2(1.),.04/an); col=mix(col,vec3(.016,.026,.034)*rebote,max(jun.x,jun.y)*.85);
    outgoingLight=mix(outgoingLight,col,uSala);`);
}

// Hormigón crema: una cara hacia la luz de poniente y las demás en sombra suave
export function pilarDentro(s, u) {
  meter(s, u, /* glsl */`
    vec3 N=inverseTransformDirection(normal,viewMatrix); float sol=smoothstep(.15,.75,dot(N,normalize(vec3(-.75,0.,.66)))), alto=clamp((vMundo.y-2.)/14.,0.,1.);
    vec3 crema=vec3(.70,.595,.455)*mix(.88,1.06,ruS(vMundo.xz*2.+vMundo.y*vec2(.8,.5)))*(.93+.14*ruS(vec2(vUvPilar.x*5.,vMundo.y*1.3)));
    vec2 q=vec2(vUvPilar.x,vMundo.y)*26.; float fp=1.-smoothstep(.25,.8,length(fwidth(q)));
    crema*=1.-fp*(.10*(ruS(q)-.5)+.28*smoothstep(.93,.97,azS(floor(q*.7)))*smoothstep(.42,.18,length(fract(q*.7)-.5)));
    float tj=abs(fract((vMundo.y-2.)/3.)-.5)*3., pj=fwidth(vMundo.y); crema*=1.-.16*clamp((tj-1.494)/max(pj,1e-4)+.5,0.,1.)*min(1.,.012/max(pj,1e-4));
    vec3 luzP=segunLuz(vec3(.62,.61,.60),vec3(.62,.47,.36),vec3(.55,.40,.26))*(.86+.28*N.x*-1.)*mix(1.08,.80,alto)+sol*segunLuz(vec3(.95,.78,.56),vec3(.38,.24,.20),vec3(.03,.045,.07))*mix(1.,.55,alto);
    outgoingLight=mix(outgoingLight,crema*luzP*mix(.72,1.,smoothstep(0.,1.2,vMundo.y-2.)),uSala);`.replaceAll('vUvPilar', 'vMapUv'));
}
