import * as THREE from '../vendor/three.module.min.js';
import { randomSource } from './winter.js';
import { drawStar } from './pine.js';

// Pigments are specified directly in display RGB. No post-processing pass or bloom buffer.
const vertexShader = `
attribute vec3 spec;
attribute vec3 tangent;
attribute float seed;
uniform float scale, blend, clockT, focus, density;
varying vec4 pigment;
varying float kind,shine,scatter;
varying vec2 orientation;

void main(){
  vec3 p = position;
  float d = spec.x;
  kind=spec.y;
  float tone=spec.z;
  float s=seed;
  float a=1.;
  vec3 c=vec3(1.);
  shine=s;
  float m=smoothstep(.0,.81,blend-.19*fract(s*37.7));
  scatter=m;
  float depth=(modelViewMatrix*vec4(p,1.)).z+14.;
  float front = smoothstep(-1.2,2.4,depth);
  if(kind<.5){
    vec2 v=(mat3(modelViewMatrix)*tangent).xy;
    orientation=normalize(v+vec2(.0001));
    d*=clamp(length(v),.55,1.25)*mix(1.47,1.,density);
    float k=tone*.81+.16*front;
    c=mix(vec3(.013,.078,.080),vec3(.044,.27,.20),smoothstep(.08,.64,k));
    c=mix(c,vec3(.335,.64,.494),smoothstep(.48,.99,k));
    if(tone>1.)c=mix(vec3(.22,.43,.38),vec3(.8,.92,.85),smoothstep(1.,1.58,tone));
    float crown=sin((p.y+2.91)*10.22+1.3*length(p.xz)+.63*cos(p.x*3.));
    c*=.59+.45*front;
    c*=.67+.40*smoothstep(-.88,.64,crown);
    c+=vec3(.013,.026,.037)*(1.-front);
    c+=vec3(.14,.075,.012)*pow(s,18.);
  }else if(kind<1.5){
    c=mix(vec3(.08,.053,.02),vec3(.35,.18,.075),tone);
    orientation=vec2(0.,1.);
  }else if(kind<2.5){
    c= tone>.5 ? vec3(.91,.57,.156) : vec3(.8,.095,.065);
  }else if(kind<3.5){
    c=mix(vec3(1.,.416,.067),vec3(1.,.772,.34),tone);
    d*=.975+.06*sin(clockT*1.36+s*32.);
    a=mix(.37,1.,smoothstep(-1.,.4,depth));
  }else if(kind<4.5){
    c=mix(vec3(.52,.267,.052),vec3(1.,.87,.46),tone)*(.55+.53*front);
  }else if(kind<5.5){
    c=mix(vec3(1.,.54,.152),vec3(1.,.926,.61),tone);
  }else c=vec3(1.,.94,.66);
  if(m>0.){
    // Each seed traces a reversible curve into one of three spiral arms.
    vec3 chaos=fract(vec3(s,fract(s*231.69),fract(s*17.1))*vec3(147.23,264.09,337.3));
    chaos+=dot(chaos,chaos.yzx+33.33);
    chaos=fract((chaos.xxy+chaos.yxx)*chaos.zyx);
    float f=chaos.x;
    float r=pow(f,.71);
    float a1=mod(floor(s*600.),3.)*2.094395 + r*4.9 + clockT*.065 + (chaos.y-.5)*(.39+r*.84);
    float z=chaos.z-.5;
    vec3 dest=vec3(cos(a1)*r*4.38, sin(a1)*r*3.74+z*1.21, z*3.5+sin(a1)*r*1.16);
    dest.y+=.26*sin(s*93.+clockT*.35);
    float w=sin(m*3.141593);
    p=mix(p,dest,m)+w*vec3(cos(s*76.+m*2.1),sin(s*69.+m*1.7),0.)*(.46+r*.78);
    d=mix(d,kind<1.5 ? .015+.054*pow(fract(s*915.),6.) : (kind<2.5 ? .063 : d),m);
    c=mix(c,mix(vec3(.51,.914,.89),mix(vec3(1.,.647,.24),vec3(1.,.955,.76),fract(s*171.)),step(.19,fract(s*53.))),m);
    if (kind<1.5) a*=mix(1.,smoothstep(.786,1.,fract(s*99.07)),m);
    if(kind>3.5 && kind<4.5)a*=1.-m;

  }
  if (focus>0.) {
    float turn=focus*(.5+s)*3.14159;
    p.xy=mat2(cos(turn),sin(turn),-sin(turn),cos(turn))*p.xy;
    p*=1.-.968*focus;
    c=mix(c,vec3(1.,.822,.428),focus);
    a*=1.-smoothstep(.58,1.,focus);
    d*=1.-.69*focus;
  }
  pigment=vec4(c,a);
  float minimum=kind<1.5?1.7:1.24;
  gl_PointSize=max(minimum,d*scale);
  gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
  if(a<.02)gl_Position=vec4(2.,2.,2.,1.);
}
`;
const fragmentShader = `
varying vec4 pigment;
varying float kind,shine,scatter;
varying vec2 orientation;
void main(){
  vec2 uv=(gl_PointCoord-.5)*2.;
  float r=length(uv);
  vec4 color=pigment;
  if(r>1.)discard;
  if(kind<1.5){
    float l=dot(uv,vec2(orientation.x,-orientation.y));
    float w=abs(dot(uv,orientation.yx));
    float width=kind<.5?.22-.11*l:.42;
    width=mix(width,.96,smoothstep(.19,.84,scatter));
    if(w>width) discard;
    color.rgb*=1.+l*.18*(1.-scatter);
    color.a*=1.-scatter*smoothstep(.42,1.,r);
  }else if(kind<2.5){
    vec3 particle=color.rgb;
    vec3 n=vec3(uv,sqrt(max(0.,1.-r*r)));
    float nl=dot(n,normalize(vec3(-.53,-.64,.52)));
    float rim=pow(1.-n.z,1.6);
    color.rgb*=.31+.84*max(nl,0.)+.37*smoothstep(.44,.96,uv.y);
    color.rgb+=vec3(1.,.75,.43)*(.42*rim+.19*pow(max(nl,0.),6.));
    color.rgb+=vec3(1.,.98,.84)*(1.3*exp(-57.*dot(uv+vec2(.30,.45),uv+vec2(.30,.45)))+.65*exp(-180.*dot(uv-vec2(.49,.35),uv-vec2(.49,.35))));
    color.rgb+=vec3(.32,.23,.10)*smoothstep(.92,.98,r);
    color.rgb=mix(color.rgb,particle,scatter);
  }else if(kind<3.5){
    color.rgb*=.51+.85*exp(-10.*r*r);
    color.rgb+=vec3(1.,.87,.54)*(1.-smoothstep(.08,.17,r));
    color.a*=(.19*exp(-4.8*r*r)+.25*exp(-31.*r*r)+.70*(1.-smoothstep(.073,.131,r)));
  }else if(kind<5.5){
    color.a*=1.-smoothstep(.39,1.,r);
  }else{
    float ray=pow(max(0.,1.-abs(uv.x*uv.y)*23.),3.);
    color.a*=ray*(1.-r);
  }
  if(color.a<.015)discard;
  gl_FragColor=color;
}
`;

export function threeRenderer(canvas, groups) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: false,
    powerPreference: 'low-power',
  });
  renderer.setClearColor(0, 0);
  const camera = new THREE.OrthographicCamera(-5, 5, 5, -5, 0.1, 60);
  const scene = new THREE.Scene(),
    tree = new THREE.Group();
  scene.add(tree);
  camera.position.set(0, 1.22, 13.947);
  camera.lookAt(0, 0, 0);
  const uniforms = {
    scale: { value: 1 },
    blend: { value: 0 },
    clockT: { value: 0 },
    focus: { value: 0 },
    density: { value: 1 },
  };
  let foliage, nLeaves;
  for (const [name, points] of Object.entries(groups)) {
    const g = new THREE.BufferGeometry(),
      buf = new THREE.InterleavedBuffer(points, 10);
    for (const [attr, size, offset] of [
      ['position', 3, 0],
      ['spec', 3, 3],
      ['tangent', 3, 6],
      ['seed', 1, 9],
    ])
      g.setAttribute(attr, new THREE.InterleavedBufferAttribute(buf, size, offset));
    const glow = name === 'lights';
    const mat = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms,
      transparent: true,
      depthWrite: !glow,
      blending: glow ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    const obj = new THREE.Points(g, mat);
    obj.frustumCulled = false;
    obj.renderOrder = glow ? 3 : name === 'leaves' ? 1 : 2;
    tree.add(obj);
    if (name === 'leaves') {
      foliage = g;
      nLeaves = points.length / 10;
    }
  }
  const star = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: new THREE.CanvasTexture(drawStar(document.createElement('canvas'))),
      transparent: true,
      depthTest: false,
      depthWrite: false,
    }),
  );
  star.position.y = 4.08;
  star.renderOrder = 4;
  scene.add(star);
  return {
    resize({ w, h, unit, x, y }, density, pixelRatio) {
      renderer.setPixelRatio(pixelRatio);
      renderer.setSize(w, h, false);
      Object.assign(camera, {
        left: -x / unit,
        right: (w - x) / unit,
        top: y / unit,
        bottom: (y - h) / unit,
      });
      camera.updateProjectionMatrix();
      uniforms.scale.value = unit * pixelRatio;
      uniforms.density.value = density;
      foliage.setDrawRange(0, Math.round(nLeaves * density));
    },
    draw({ angle, blend, time, focus }) {
      uniforms.blend.value = blend;
      uniforms.clockT.value = time;
      uniforms.focus.value = focus;
      tree.rotation.y = angle * (1 - 0.9 * blend) + 0.042 * Math.sin(time * 0.29);
      const size = (3.67 + 0.067 * Math.sin(time * 1.38)) * (1 - 0.93 * blend) * (1 - focus);
      star.position.y = 4.08 * (1 - focus) * (1 - blend);
      star.material.opacity = (1 - blend) * (1 - focus);
      star.scale.set(size, size, 1);
      renderer.render(scene, camera);
    },
  };
}

// GPU-less browsers retain manual control, using a reduced projection of the same tree.
export function flatRenderer(canvas, groups) {
  const c = canvas.getContext('2d');
  const star = drawStar(document.createElement('canvas'));
  let frame;
  return {
    resize(view) {
      frame = view;
      canvas.width = view.w;
      canvas.height = view.h;
    },
    draw({ angle, blend, focus }) {
      const { w, h, unit, x, y } = frame;
      c.clearRect(0, 0, w, h);
      c.save();
      c.translate(x, y);
      c.scale(unit * (1 - focus), unit * (1 - focus));
      const co = Math.cos(angle),
        si = Math.sin(angle);
      for (const [name, arr] of Object.entries(groups)) {
        const skip = name === 'leaves' ? 6 : 1;
        for (let i = 0; i < arr.length; i += 10 * skip) {
          const a = arr[i],
            b = arr[i + 1],
            z = arr[i + 2],
            type = arr[i + 4],
            tone = arr[i + 5],
            s = arr[i + 9];
          const depth = z * co - a * si;
          if (type >= 2 && depth < -0.2) continue;
          let xx = a * co + z * si,
            yy = -b + depth * 0.088;
          let r = arr[i + 3] * (type === 3 ? 0.123 : type === 2 ? 0.5 : type === 5 ? 0.19 : 0.39);
          c.fillStyle =
            type < 1
              ? tone > 1
                ? '#a2c4ac'
                : tone < 0.38
                  ? '#062421'
                  : tone < 0.7
                    ? '#115245'
                    : '#338160'
              : type === 1
                ? '#4b331c'
                : type === 2
                  ? tone < 0.5
                    ? '#be291b'
                    : '#eeb252'
                  : '#ffe492';
          if (blend > 0) {
            const t = s * 21 + angle * 0.19;
            xx += (4.3 * Math.sin(t) * s - xx) * blend;
            yy += (3.9 * Math.cos(t) * s - yy) * blend;
            r *= 1 - 0.68 * blend;
            if (s % 0.13 < blend * 0.11) continue;
            if (blend > 0.44) c.fillStyle = s % 0.07 > 0.03 ? '#ffc55e' : '#fff9d2';
          }
          if (type === 3) {
            c.shadowBlur = 11;
            c.shadowColor = '#ff9600';
          }
          c.beginPath();
          c.arc(xx, yy, r, 0, Math.PI * 2);
          c.fill();
          c.shadowBlur = 0;
        }
      }
      c.globalAlpha = 1 - blend;
      c.drawImage(star, -1.75, -5.83, 3.5, 3.5);
      c.restore();
    },
  };
}

export function snowfall(canvas) {
  const c = canvas.getContext('2d');
  const rng = randomSource(586);
  const flakes = Array.from({ length: 300 }, () => [rng(), rng(), Math.pow(rng(), 3), rng()]);
  let view, count;
  return {
    resize(v, density, ratio) {
      view = v;
      count = Math.min(300, Math.round((65 + (v.w * v.h) / 5900) * (0.57 + 0.43 * density)));
      canvas.width = v.w * ratio;
      canvas.height = v.h * ratio;
      c.setTransform(ratio, 0, 0, ratio, 0, 0);
    },
    draw(time) {
      const { w, h } = view;
      c.clearRect(0, 0, w, h);
      for (let i = 0; i < count; i++) {
        const [fx, fy, z, r] = flakes[i],
          sz = 0.56 + z * (r > 0.85 ? 4.4 : 1.39);
        const xx = (fx * w + Math.sin(time * 0.45 + 12 * r) * (12 + z * 8) + time * (1 + z * 4) + w) % w;
        const yy = ((fy * h + time * (9 + 21 * z + 7 * r)) % (h + 24)) - 12;
        c.globalAlpha = 0.27 + 0.45 * r;
        if (sz > 2) {
          const g = c.createRadialGradient(xx, yy, 0, xx, yy, sz * 1.6);
          g.addColorStop(0, '#eefbffaf');
          g.addColorStop(1, '#def1ff00');
          c.fillStyle = g;
          c.fillRect(xx - sz * 2, yy - sz * 2, sz * 4, sz * 4);
        } else {
          c.fillStyle = '#edf9ff';
          c.beginPath();
          c.arc(xx, yy, sz, 0, Math.PI * 2);
          c.fill();
        }
      }
      c.globalAlpha = 1;
    },
  };
}
