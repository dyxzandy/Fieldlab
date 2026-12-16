// Pip searches the same instrument definitions as the equipment shelf. Keep
// the vocabulary local so the installed app works with no network or account.
import {inventory} from './tool-shelf.js';
import {MAX_PARTS} from './capacity.js';
import {toolByKind,toolsFor} from './tools.js';
import {MAX_COMPONENTS,MAX_WIRES} from './circuit.js';

const equipment={
  Cart:['trolley dynamics car 小车','Drop a mass onto the cart to load it, then try a ramp.'],
  Block:['box crate wooden 方块 木块','Try the same block on two surfaces and compare stopping distances.'],
  Mass:['weight load masses 砝码 质量','Place one on a cart or block to load it. Drag it away to unload.'],
  Ball:['sphere marble bounce 球 小球','Raise the ball in Pose and vary its restitution to test the rebound.'],
  Puck:['hockey collision 冰球','Give two pucks different X and Z speeds and compare their momenta.'],
  Cylinder:['roller 圆柱','Turn the cylinder on its side to explore rolling.'],
  Domino:['dominoes tile chain reaction 多米诺 骨牌','Try a row with different gaps and give the first tile a little spin.'],
  Plank:['board 木板','Rest a plank on two supports to make a bridge.'],
  Wheel:['disc disk rolling 轮子','Compare its descent on a ramp with a hoop of the same diameter.'],
  Hoop:['ring rim 圆环','Roll it down a slope and compare it with a solid wheel.'],
  Cone:['圆锥','Try tipping the cone and changing its height.'],
  Beam:['lever seesaw torque balance 杠杆','Try a hinge at the center and compare the effect of different loads.'],
  Ramp:['incline inclined slope plane track 斜面 斜坡','Change the angle in Setup or the rise in Size. Try a cart at the top.'],
  Platform:['table deck stage 平台','Adjust the deck height and slide a body under it.'],
  Wall:['barrier fence boundary 墙','Place the wall across a path and test the bounce.'],
  Bumper:['barrier bounce buffer 挡板','Adjust restitution and compare the rebound speeds.'],
  Post:['pillar column pivot support 支柱','Use a post as a static support.'],
  Steps:['stair staircase stairs 台阶','Try a rolling ball or build a staircase from several sets.'],
  Anchor:['support fixed pivot 锚点 固定点','Add a ball and a rod to make a pendulum.'],
  Mat:['surface ice sand rough frictional 摩擦 摩擦面','Open Surface to choose ice, mat or sand and change friction.'],
  Trampoline:['bouncy springboard 蹦床','Change restitution and drop a ball onto the surface.'],
  Conveyor:['belt moving 传送带','Vary the belt speed and watch the object on top.'],
  Spring:['oscillator elastic hooke 弹簧','Connect two pieces, then vary stiffness, damping or rest length.'],
  Rope:['string cord tension cable 绳子 绳','Connect two pieces and set a maximum length. A slack rope carries no tension.'],
  Rod:['pendulum rigid link 摆 单摆 刚杆','Connect two pieces to hold them a fixed distance apart.'],
  Hinge:['joint pivot 铰链','Choose a moving piece first. It pivots about its local Z axis.'],
  Gate:['photo timer speed sensor light 光电门','Place the opening across the path. Leave room under the bar and between the posts.']
};
const devices={
  Battery:['power supply cell voltage source 电池 电源','Set the DC voltage. Red is positive.'],
  Switch:['open close break 开关','Close the switch to complete a path.'],
  Resistor:['resistance resistors resistants ohm Ω fixed 电阻','Change resistance to see how current responds.'],
  Rheostat:['variable resistor resistance adjustable 滑动变阻器 变阻器','Adjust resistance with a slider.'],
  Ammeter:['current amps amperes ampere amp 电流表 安培表','Connect in series with the load. Positive current enters red.'],
  Voltmeter:['voltage volts potential difference 电压表 伏特表','Connect across a component to read red minus black.'],
  Lamp:['bulb light 灯泡','Brightness follows the power in a fixed resistance.'],
  Capacitor:['capacitance charge discharge energy rc farad 电容 电容器','Try a resistor in series and watch charging in the time graph.'],
  Inductor:['inductance coil magnetic solenoid rl henry 电感 线圈','Follow the current in the time graph as the field builds.'],
  Diode:['rectifier semiconductor 二极管','In this model the diode conducts from red to black above 0.7 V.'],
  LED:['light emitting diode bulb 发光二极管','Add a resistor in series to limit current.'],
  Fuse:['overload breaker protection 保险丝','The fuse opens when current exceeds its rating.'],
  Thermistor:['temperature ntc sensor heat 热敏电阻','Increase temperature to reduce the resistance of this NTC sensor.'],
  LDR:['light dependent resistor photoresistor sensor 光敏电阻','Increase illuminance to reduce resistance.']
};
const names={
  AtwoodPulley:'滑轮',HangingLeft:'左砝码',HangingRight:'右砝码',TravelRuler:'直尺',
  GraduatedBeaker:'烧杯 量杯',ImmersionBlock:'浸没物体',SpringScale:'弹簧秤 测力计',RetortStand:'铁架台',
  PumpPiston:'活塞',HydraulicGauge:'油压表',GlassLens:'lenses 透镜 凸透镜 凹透镜',LensArrow:'物箭头',
  CurvedMirror:'镜子 反射镜 凸面镜 凹面镜',RayBox:'raybox 光线盒',RayProtractor:'量角器',OpticalRule:'光具座',
  SlitPlate:'双缝',SlitScreen:'光屏',GratingPlate:'光栅',PolarizerA:'偏振片',PolarSensor:'光度计',
  WaveString:'琴弦',TuningFork:'音叉',AirColumn:'共鸣管',RippleTank:'水波槽',RippleProbe:'探头',
  MixingCup:'量热器',ThermalProbe:'温度计',LabBalance:'天平',GasSyringe:'注射器',GasGauge:'压力表',
  ChargeA:'电荷',ElectricProbe:'电场探头',InductionRotor:'线圈',LeftMagnet:'磁铁 左磁铁',RightMagnet:'磁铁 右磁铁',
  Galvanometer:'检流计',AcSupply:'交流电源',AcMeter:'交流电压表',VacuumPhotocell:'光电管'
};
const experiments={
  pulley:'atwoods 阿特伍德机',buoyancy:'archimedes 浮力',hydraulics:'pascal 液压机',
  lens:'optics 成像',mirror:'reflection 反射',refraction:'snell critical angle 折射',
  interference:'young fringes 干涉',grating:'衍射',polarizers:'malus 偏振',
  string:'standing waves harmonics 驻波',resonance:'sound pipe 共振',ripple:'water waves 水波',
  calorimetry:'heat specific thermal 比热容',idealgas:'boyle charles 理想气体',charges:'electrostatics coulomb 库仑定律',
  faraday:'generator lenz electromagnetic 电磁感应',transformer:'ratio voltage 变压器',photoelectric:'einstein photons 光电效应'
};

// title, search vocabulary, answer, optional control to open
const topics={
  blank:['Start from scratch','blank empty sandbox clear canvas new build 空白',
    'Start with an empty Mechanics canvas. This replaces the current layout. Undo restores it, or save a copy in Designs first.','blank'],
  build:['Build an experiment','start blank table build create sandbox creative open world explore freedom placing tools equipment how play 搭建 自由',
    'Use Tools to place individual pieces on the canvas, then press Run. Mix instruments from different topics. Try pointing a ray box into a beaker of water.','tools'],
  standalone:['Use a tool on its own','standalone alone independent optional required need setup without free mix match 自由实验 单独',
    'Press Run with just the pieces you placed. Pinned instruments work in place. Choose Release only if you want gravity or collisions to move them. Guided setups are optional.'],
  blueprints:['Save a blueprint','blueprints blueprint reusable assembly save group paste selection build 蓝图',
    'Select a group, open Blueprints and save the selection. Place copies of that build anywhere on the canvas.','blueprints'],
  explore:['Explore the canvas','explore walk move camera free flight fly roam wasd world 探索 漫游',
    'In Explore, move with W, A, S and D. Press Q to go down or E to go up. Hold Shift to travel faster and press Escape to leave.','explore'],
  repeat:['Place several copies','repeat repeatedly multiple placing row stamp many chain 连续',
    'Turn on Place repeatedly in Equipment, choose a tool and tap each location. R rotates the next piece. Choose Done or press Escape to stop.','repeat'],
  move:['Move and lift','move raise lower float position coordinates vertical pose height 提升 移动',
    'Drag to move across the floor. Hold Alt and drag to lift a piece, or open Pose to enter the position. Turn off Snap to supports for free placement.'],
  rotate:['Rotate in 3D','turn roll yaw tilt degrees rotate rotation pivot 旋转',
    'Choose Pose for precise angles. R turns 90°, [ and ] turn 15°, or hold Shift with them for 1°. On a ramp, turn off Snap to supports to rotate freely.'],
  select:['Select several pieces','multiple selection multi select group together shift box 全选 多选',
    'Shift-click pieces or Shift-drag a box around them. On touch, turn on Select multiple. Drag a selected piece to move the group.'],
  copy:['Copy a group','copy duplicate clone group paste 复制',
    'Select the pieces, then choose Copy or press Ctrl or Cmd + D. Links and wires between selected endpoints are copied with them.'],
  size:['Stretch or resize','resize stretch scale size ratios proportions wider length width height bigger blue corners 调整大小 拉伸 缩放',
    'Drag a blue corner for independent length and width. Press S for individual dimensions or Keep proportions. Round bases use a diameter. Resizing keeps mass fixed.','size'],
  setup:['Optional guided experiments','finish missing parts pieces setup kit complete 缺少 配齐',
    'Choose Setups in Equipment for a guided experiment. Use Tools to add equipment one piece at a time. You can run the pieces you already have.'],
  arrange:['Move between setups','join separate split align setup regroup station rearrange detach 组合',
    'Open the guided options in Properties to separate a piece, group compatible instruments or align them again.'],
  transfer:['Use a reading','transfer link connect across experiments values units readings 读数',
    'Choose Use a reading on a complete setup. Only compatible units and values within the destination range appear. A link cannot create a feedback loop.'],
  release:['Let an instrument move','unpin release anchored gravity drop falling instrument rigid body physics free dynamic static 固定 解锁',
    'Pinned instruments work in place. To let gravity and collisions move one, select it and choose Release under Properties → Instrument. Choose Pin to fix it again.'],
  motion:['Control motion','speed velocity force spin arrows acceleration initial momentum apply push movement 施加力 速度',
    'Select an unpinned body and open Motion. Set speed, force or spin on each axis. Amber arrows show applied forces. Check Body for locked axes.'],
  fall:['Test free fall','free fall drop gravity experiment',
    'Lift two unpinned balls to the same height. Set different masses and zero air resistance. Run the trial and compare their vertical accelerations.'],
  gravity:['Change gravity','gravity vector environment earth moon zero friction floor rails 重力',
    'Choose Environment to adjust downward gravity, horizontal gravity, friction and rails. For weightlessness, set all three gravity components to zero.'],
  guides:['Grid and guides','snap grid guides reference lines alignment 参考线 对齐 网格',
    'Auto-adjust lines up edges and centers and clears overlaps on drop. Hold X to bypass it, or switch it off under Grid and snapping. G toggles guides. B toggles grid snapping.','snap'],
  measure:['Measure distance','measure distance ruler length height meter stick tape 尺子 测量',
    'Press M or choose the ruler. Tap two points or drag between them. Switch to a front or side view to measure height.'],
  gate:['Check a photogate','photogate crossing missed collision timing speed count blocked sensor 光电门',
    'Compare the body with Clear opening in Size. It must pass the solid frame and interrupt a beam when its center crosses the gate. Try quarter speed.'],
  links:['Connect two pieces','attach join link rope spring rod hinge connector connect endpoints 连接',
    'Place two pieces and choose a connector. At least one end must move. For a hinge, choose the moving piece first. Mounted masses, photogates and other links cannot be endpoints.'],
  collision:['Resolve a collision','collisions impact hit overlap crashing red corner blocked 碰撞',
    'Auto-adjust finds room when you drop a piece. If red corners remain, move it or raise it in Pose. Try a smaller size to pass through a narrow opening.'],
  pendulum:['Make a pendulum','pendulum swinging swing oscillator',
    'Set an anchor above the floor, put a ball below and to one side, then choose Rod to connect them. Leave the ball unpinned and run the trial.'],
  load:['Load a cart','load mass weight cart block mount unload payload 砝码',
    'Place a mass on a cart or block with Snap to supports on. Each holds one attached mass. Drag the mass off to unload it.'],
  run:['Run a trial','run play start experiment simulate simulation pause restart stopped step 运行 开始',
    'Press Run or Space to start a trial with the pieces on the canvas. Pinned instruments work in place. Press Space again to pause. A trial lasts up to 30 seconds.'],
  edit:['Return to editing','edit trial reset paused stuck delete move add during running locked 修改',
    'Export trial data first. Reset restores the starting layout and clears the current trial graph. You can then move, resize or add pieces.'],
  graph:['Plot a measurement','chart plot graph time customize compare data speed force acceleration momentum energy axes 曲线 图表 加速度',
    'In Live data, choose Customize. Pick the body and both axes, then compare another measurement or trial. In Circuits, choose a reading in the time graph.','graph'],
  wire:['Connect or remove a wire','wire wires wiring lead cable connect circuit delete remove terminal 电线 导线 接线',
    'In Circuits, drag from one terminal to another or tap both in turn. Tap a wire to remove it. Multiple wires can share a terminal.','circuits'],
  current:['Check current and voltage','meter circuit no zero current electrical short open undefined fault dash bulb light 电路故障',
    'Check for a closed path through the battery and a load. Put the ammeter in series and the voltmeter across two points. A dash means the reading is undefined.','circuits'],
  flat:['Why is the time graph flat?','flat line circuit transient time graph steady dc capacitor inductor 充电',
    'A steady DC circuit can give a flat line. Try RC charging with a capacitor or an RL circuit with an inductor. Meters show steady DC.','circuits'],
  save:['Save or open a design','save import export load open file json svg download designs share 保存 导入 导出',
    'Open Designs to save a copy, import a design or export JSON. Editable Fieldlab SVG files can also be reopened. Export a file to transfer a design to another device.','setup'],
  record:['Keep your data','csv record measurements export data notebook history 记录',
    'Choose Record to keep readings in the notebook for this session. Download a CSV before resetting a trial or closing Fieldlab.'],
  limits:['What can’t I do?','limits limitations constraints restrictions unsupported impossible maximum many pieces cannot cant 禁止 限制 不能',
    'A canvas holds up to '+MAX_PARTS+' pieces. Mix instruments in Mechanics and use Live data for graphs. Some guided formulas have their own inputs. Wire components in Circuits.'],
  pouring:['Pour between vessels','pouring transfer liquid tip hot cool mix water 倒水',
    'Place two open vessels. Select the pinned one you want to pour from. In Instrument, choose Pour into… and pick the receiver. Press Run at 0.25×. You can also tilt it by hand in Pose. Only liquid that reaches the opening enters the second vessel.'],
  fluids:['Drop an object into water','water splash fluid liquid spill pour flow sink float 液体 水花 浮力',
    'Drag a small object over an open beaker or ripple tank, then press Run. Try 0.25× speed. Change Water fill in Instrument. Graph buoyancy and displaced water in Live data. Spills can fall into other open vessels.','splash'],
  freeLight:['Build a light path','rays lamp free optics mirror lens screen block beam reflect 光线',
    'Point the ray box at a lens, a mirror or a beaker of water. Drag an object across the beam to see where the light stops.'],
  waterLight:['Bend light in water','ray box beam aim water beaker refraction snell angle bend 折射 光线 水',
    'Aim a ray box at the water surface from above. Try a slanted beam, then aim straight down. Watch how the ray changes direction as it enters the water.','refraction'],
  fieldMotion:['Make magnets move','attract repel magnet poles polarity charge dipole field 磁力 吸引 排斥',
    'Place two magnets 20 cm apart with the poles facing. Select one, choose Release, then Run. Turn it 180° to reverse the force. Charges also interact across setups. Try zero gravity to isolate small forces.'],
  instruments:['Measure by touch','balance pan weigh mass thermometer probe hot cold temperature 温度 天平',
    'Place a free object on the balance pan and let it settle. For temperature, lower the tip of a thermometer into an open beaker. The readings follow the equipment on the canvas.'],
  models:['Mix different experiments','combine connect circuit mechanics magnetic magnetism battery wires equipment tools workspaces 联动',
    'Mix tools on the main canvas and link compatible readings. Circuit wiring and the magnetic field map have separate workspaces. A nearby magnet does not automatically drive a circuit.'],
  ar:['Can I use AR?','augmented reality ar phone mobile camera android ios 增强现实',
    'The web and installed browser apps use a virtual canvas. Camera AR requires a native Unity build on a compatible mobile device.'],
  pip:['What can Pip do?','help pip guide ask you capabilities search tips do 帮助',
    'I can find tools and setups, explain controls and help diagnose a blocked trial. I search Fieldlab’s built-in guide offline. Try “lens”, “how to resize” or “why can’t I run?”','guide']
};
const commands={
  mechanics:['Open the main canvas','mechanics main sandbox canvas table 力学','Build freely with individual pieces or complete setups.'],
  circuits:['Open Circuits','circuit circuits electric electrical dc electronics 电路','Wire components, inspect meter readings and plot changes over time.'],
  magnetism:['Open Magnetism','magnetism magnetic field compass map 磁场 磁学','Explore the field around magnets and current-carrying wires.'],
  labs:['Browse guided labs','more labs lessons experiments investigations 实验','Explore a guided experiment and bring its tools to the main canvas.'],
  tools:['Browse equipment','tools equipment library inventory all toolbox catalogue catalog 器材 工具','Choose individual tools or full setups.'],
  shortcuts:['Keyboard shortcuts','shortcuts keys controls hotkeys 快捷键','Find the keys for movement, selection and editing.'],
  camera:['Choose a view','camera orbit rotate view top side front perspective 视角','Set a camera angle to line up pieces.'],
  focus:['Focus on a piece','focus selection selected zoom lost 找到','Frame the selection with F.'],
  frame:['Fit everything','fit all frame home reset view zoom out lost 找回','Press 0 to bring all pieces back into view.'],
  diagram:['Show a diagram','free body diagram fbd circuit schematic force vector 受力图 电路图','Inspect a moving body’s forces or view the current circuit layout.']
};

function normalize(s){
  return s.normalize('NFKC').toLowerCase().replace(/['’]/g,'')
    .replace(/[^\p{L}\p{N}]+/gu,' ').trim()
    .replace(/\b(?:a|amp) ?meter\b/g,'ammeter').replace(/\b(?:v|volt|voltage) ?meter\b/g,'voltmeter')
    .replace(/\bcurrent meter\b/g,'ammeter').replace(/\bset ups?\b/g,'setup')
    .replace(/\b(lenses|capacitors|resistors|bulbs|carts|blocks|ramps|wires|magnets)\b/g,w=>w==='lenses'?'lens':w.slice(0,-1))
    .replace(/\bphoto gate\b/g,'photogate').replace(/\bcan not\b/g,'cannot')
}
const skip=new Set('the a an i we you my me pip please some what can could would where is are this that find get give locate search for tell show add need want like put make place use open in on of do does did from to into with and it'.split(' '));
const issue=/\b(why|cannot|cant|wont|doesnt|isnt|stuck|blocked|broken|wrong|failed|fail|missing|unable|trouble)\b|不能|无法/;
const rayTerm=/\bray ?box\b|光线盒/;
const openWater=new Set(['GraduatedBeaker','HotBeaker','CoolBeaker','RippleTank']);

// Allow a single typo, including two adjacent letters in reverse order. Never
// fuzz short catalog words such as AR and LED into unrelated tools.
function typo(a,b){
  if(a.length<3||b.length<4||Math.abs(a.length-b.length)>1)return false;
  let i=0;
  while(i<a.length&&a[i]===b[i])i++;
  if(a.length!==b.length)return a.length>b.length?a.slice(i+1)===b.slice(i):a.slice(i)===b.slice(i+1);
  return a.slice(i+1)===b.slice(i+1)||
    a[i]===b[i+1]&&a[i+1]===b[i]&&a.slice(i+2)===b.slice(i+2)
}
function relevance(term,words){
  if(words.includes(term))return 10;
  if(term.length>=2&&words.some(w=>w.startsWith(term)))return 8;
  if(term.length>=4&&words.some(w=>w.includes(term)))return 6;
  return words.some(w=>typo(term,w))?5:0
}

// Prefer a direct explanation for questions about actions or limitations.
// Simple equipment names stay direct add actions, even when they name a kit.
function intent(q,state){
  if(/\b(standalone|independent|on (?:its|my) own|without (?:a |the )?(?:full |complete )?(?:setup|kit)|no setup|skip setup|alone)\b|单独|无需套装/.test(q)||
      /\b(setup|kit)\b/.test(q)&&/\b(must|required|mandatory|optional|require|requires|requiring|have to|dont want|dont (?:need|finish|complete)|still need|forced?|need (?:the |a |to |full |complete )*setup|do i need|does .* need)\b/.test(q))return 'standalone';
  // An explicit request for a kit keeps its ordinary shelf result. Asking how
  // to aim light at a beaker should use the apparatus already on the canvas.
  const water=/\b(water|beaker|tank)\b|水/.test(q);
  const beam=rayTerm.test(q)||/\b(light|laser|beam|ray|rays|aim|bend|shine|refract)\b|光/.test(q);
  if(!/\b(kit|setup|complete|finish)\b/.test(q)&&(
      /\b(refraction|snell|snells)\b|折射/.test(q)||
      water&&beam||state.canAimWater&&/\b(aim|shine|point)\b/.test(q)||
      rayTerm.test(q)&&/\b(how|what|work|works|working|shine|aim|turn on|beam|light)\b/.test(q)))return 'waterLight';
  if(/\b(?:pour|pours|pouring|poured|mix water|transfer water|spill|spilling)\b|倒水/.test(q))return 'pouring';
  if(/\b(?:splash|splashes|float|sink|drop.*water|water.*drop)\b|水花|落水/.test(q))return 'fluids';
  if(/\b(?:light path|light rays?|trace rays?|reflect light|block light|beam of light|laser beam)\b/.test(q))return 'freeLight';
  if(/\b(?:attract|repel|attraction|repulsion|polarity|magnet.*move|move.*magnet)\b|磁力/.test(q))return 'fieldMotion';
  if(/\b(?:weigh|weighing|measure temperature|read temperature|how.*(?:thermometer|balance))\b/.test(q))return 'instruments';
  if(/\b(?:align|line up|auto adjust|bypass snapping)\b|对齐/.test(q))return 'guides';
  if(/\b(?:blank|empty|clear|new) (?:table|canvas|build|sandbox)\b|from scratch|空白/.test(q))return 'blank';
  if(/\b(?:what (?:can|do) (?:i|you|we) not|more than \d+|too many (?:pieces|tools|items)|full canvas)\b/.test(q))return 'limits';
  if(/\b(?:how|can i|what can i)\b.*\b(build|create)\b/.test(q)&&!q.includes('pendulum'))return 'build';
  if(/\bwhat (?:can|do|should) (you|pip|i|we)\b|^guide$|^how (?:do i |to )use this$|\bhelp\b$|^pip$/.test(q))return 'pip';
  if(/\b(limits?|limitations?|unsupported|restrictions?|constraints?|how many (?:pieces|parts|tools|instruments|components|wires?)|maximum)\b|what (?:cant|cannot|can t) (?:i|you|we)|不能做|限制/.test(q))return 'limits';
  if(/\b(?:collision|collisions|overlap|overlapping|red corners)\b|碰撞/.test(q))return 'collision';
  if(/\b(load|mount|unload|weight|mass)\b.*\b(cart|block)\b/.test(q))return 'load';
  if(/\bfree fall\b/.test(q))return 'fall';
  if(q.includes('pendulum')&&/\b(how|setup|build|make|kit)\b/.test(q))return 'pendulum';
  if(q.includes('gravity')&&/\b(how|change|set|turn)\b/.test(q))return 'gravity';
  if(/\b(?:ar|augmented reality)\b/.test(q))return 'ar';
  if(/\b(?:wire|wires|wiring|circuit|circuits)\b/.test(q)&&/\b(mechanics|magnets?|workspaces?|canvas|labs?|magnetism)\b/.test(q))return 'models';
  if(/\b(wires?|wiring|terminals?)\b|接线|导线|\bconnect\b.*\b(battery|lamp|meter|resistor|ammeter|voltmeter)\b/.test(q))return 'wire';
  if(/\b(?:circuit|current|meter|bulb)\b/.test(q)&&/\b(no|zero|short|fault|undefined|wont|why|stopped)\b/.test(q))return 'current';
  if(/\b(flat|steady)\b.*\b(line|graph|trace)\b|graph.*flat/.test(q))return 'flat';
  if(/\b(?:photogate|gate)\b/.test(q)&&issue.test(q))return 'gate';
  if(/\b(graphs?|charts?|plot|compare)\b/.test(q)||q.includes('图表'))return 'graph';
  if(/\b(missing|finish|incomplete|complete)\b|缺少|配齐/.test(q)&&
    /\b(setup|pieces?|parts?|kit)\b|^(?:complete|finish)$|缺少|配齐/.test(q)){
    if(/\b(run|running|play|simulate|start trial)\b|运行/.test(q))return 'run';
    if(/\b(incomplete|without|skip)\b/.test(q))return 'standalone';
    return 'setup'
  }
  if(/\b(fluid dynamics|liquid simulation)\b/.test(q))return 'fluids';
  if(/\bblueprints?\b/.test(q))return 'blueprints';
  if(/\b(repeat|repeatedly|repeated|stamp|many copies)\b/.test(q))return 'repeat';
  if(/\b(wasd|explore|fly|roam|walk)\b/.test(q))return 'explore';
  if(/\b(unpin|release)\b/.test(q)||state.selected?.locked&&/\b(fall|move|drop)\b/.test(q)&&issue.test(q))return 'release';
  if(/\b(select|selection)\b.*\b(many|several|multiple|group|together|two|all)\b|多选/.test(q))return 'select';
  if(/\b(resize|stretch|resizing|wider|taller|longer|proportions|blue corner|bigger|smaller|narrower|size)\b/.test(q))return 'size';
  if(/\b(rotate|tilt|turn|spin)\b/.test(q)&&!q.includes('camera')&&!q.includes('turn on')&&!q.includes('turn off'))return 'rotate';
  if(/\b(attach|connect|endpoints?|hinges?|springs?|ropes?)\b/.test(q)&&/\b(how|why|attach|connect|endpoints?)\b/.test(q))return 'links';
  if(/\b(copy|duplicate|clone|ctrl d|cmd d)\b/.test(q))return 'copy';
  if(/\b(csv|notebook|export data|record readings)\b/.test(q))return 'record';
  if(/\b(import|export|save|json|svg)\b/.test(q))return 'save';
  if(/\b(snap|snapping|alignment|guides)\b/.test(q))return 'guides';
  if(/\b(edit|reset trial)\b/.test(q)||state.mode&&state.mode!=='design'&&/\b(add|move|delete)\b/.test(q)&&issue.test(q))return 'edit';
  if(/\b(run|running|play|simulate|pause|resume|start trial)\b|运行/.test(q))return 'run';
  if((state.blocked||state.problem)&&issue.test(q))return 'run';
  if(/\b(stuck|immobile)\b/.test(q))return 'motion';
  if(/\b(why|how)\b/.test(q)){
    if(/\b(move|raise|lift|position)\b/.test(q))return 'move';
    if(/\b(build|begin|start|play|create)\b/.test(q))return 'build';
    if(/\b(force|velocity|speed|motion)\b/.test(q))return 'motion'
  }
  if(issue.test(q))return 'limits'
}
function answer(id,state,q,requested=false){
  const [title,,detail,action]=topics[id];
  const result={type:'help',id,title,detail,action};
  const {workspace,mode,missing,selected}=state;
  const blocked=state.blocked||state.problem;
  if(id==='waterLight'){
    if(mode==='run'||mode==='pause'){
      result.detail='Watch where the beam meets the water. Pause to inspect the path, then reset to change the angle.';
      delete result.action
    }else if(state.canAimWater){
      result.detail='Aim the ray box into the water already on your canvas. Tilt the beam to see how its direction changes at the surface.';
      result.action='aimWater'
    }
  }
  if(id==='limits'&&(workspace==='circuits'||/\b(wires?|circuits?|components)\b/.test(q)))
    result.detail='A circuit can have up to '+MAX_COMPONENTS+' components and '+MAX_WIRES+' wires. It models DC circuits with ideal wires and meters. For AC, try the transformer setup on the main canvas.';
  else if(id==='limits'&&workspace==='magnetism')
    result.detail='This map combines static fields in air. The magnets stay where you place them. Earth’s field and induction are omitted. Try the Faraday induction setup on the main canvas.';
  else if(id==='limits'&&workspace==='labs')
    result.detail='Each guided experiment uses its own controls. Choose Add tool or Add setup to bring the pieces to the main canvas, where you can mix, release and connect them.';
  if(id==='release'&&selected?.locked){
    if(toolByKind(selected.kind)){
      if(mode==='design')result.action='release'
    }else result.detail='Open Body → Locks and choose Unpin. Unlock each axis you want the body to move along.'
  }
  if(id==='graph'){
    if(workspace==='circuits')result.detail='Pick a component and reading in the time graph. Use Sweep for a range of voltages or resistances.';
    if(workspace==='labs')result.detail='Choose Graph and vary a control to compare how a reading changes across its range.';
    if(workspace==='magnetism')result.detail='Sweep the probe position, current or pole strength. Record measurements and use the notebook to export them.'
  }
  if(id==='setup'&&requested&&missing?.length&&mode==='design'){
    result.detail='You can run your design now. The guided version also includes '+missing.join(', ')+'.';
    result.action='finish'
  }
  if(id==='run'){
    if(blocked){
      result.title=workspace==='circuits'?'Check the circuit':'What’s blocking the trial?';
      result.detail=typeof blocked==='string'?blocked:[blocked.message,blocked.hint].filter(Boolean).join(' ');
      if(blocked.action)result.action=blocked.action
    }
    else if(workspace==='magnetism')result.detail='Drag the compass or a field source to update the reading. The field map is static, so there is no timed trial.';
    else if(workspace==='labs')result.detail='Use the blue handles or controls for live readings. Some labs also have Play and Pause. Choose Add tool to use one instrument on the main canvas.'
    else if(workspace==='circuits')result.detail='The circuit updates as you edit. Use the time graph in the sidebar to follow a capacitor or inductor.';
    else if(mode==='pause')result.detail='Resume the trial or advance it one step at a time. At 30 seconds, export any readings and reset to try again.';
    else if(mode==='run')result.detail='The trial is running. Press Space to pause. Export the data before you reset.'
  }
  return result
}

// The default tip follows the selected object. A guided experiment's missing
// slots are irrelevant here, even if the tool belongs to a partly built kit.
export function instrumentTip(state){
  const kind=state.selected?.kind,d=toolByKind(kind);
  if(!d)return null;
  if(state.canAimWater&&(kind==='RayBox'||openWater.has(kind)))return answer('waterLight',state,'');
  if(kind==='RayBox')return {title:'Aim the ray box',detail:'The ray box shines on its own. Turn it in Pose to direct the beam, or aim it at water to see the light bend.',action:'refraction'};
  if(openWater.has(kind))return {title:d.name,detail:'Try dropping a small object into the water or lowering a thermometer tip through the surface. Press Run to watch the motion.',action:'splash'};
  if(['GlassLens','CurvedMirror','SlitSource','GratingSource','PolarLamp'].includes(kind))return answer('freeLight',state,'');
  if(['LabBalance','ThermalProbe','GasThermometer'].includes(kind))return answer('instruments',state,'');
  if(['LeftMagnet','RightMagnet'].includes(kind))return answer('fieldMotion',state,'');
  if(['ChargeA','ChargeB','ElectricProbe','CoulombGauge'].includes(kind))
    return {title:'Explore the electric field',detail:'Move a field probe around a charge. Compare the reading near the charge and farther away. Try reversing the sign of the charge.'};
  return {title:d.name,detail:'Press Run to test your design as it is. Use Pose to move or tilt this piece. In Properties, choose Release if you want it to move during a trial.'}
}

export function createGuideIndex({groups,name}){
  const index=[];
  function entry(type,id,title,detail,tags='',related=''){
    const key=normalize(title);
    index.push({type,id,title,detail,key,words:key.split(' '),
      tags:normalize(tags).split(' '),related:normalize(related).split(' ')})
  }
  const {tools,setups}=inventory(groups,name);
  for(const {kind,name:title,section,core,lab,keywords} of tools){
    if(core){
      const [tags='',hint=section]=equipment[kind]||[];
      entry('tool',kind,title,hint,kind+' '+tags,section);
      continue
    }
    const d=toolByKind(kind);
    const controls=lab.controls.filter(([k])=>d.keys.includes(k)).map(([,label])=>label).join(', ');
    const hint=lab.title+(controls?' · '+controls:'');
    entry('tool',kind,title,hint,[kind,d.aliases,d.name,names[kind]].join(' '),[keywords,controls,section].join(' '))
  }
  for(const {lab,keywords,topic} of setups){
    const pieces=toolsFor(lab.id);
    entry('kit',lab.id,lab.title,pieces.length+' pieces · '+pieces.map(t=>t.name).join(', '),
      lab.id+' '+experiments[lab.id],keywords+' '+topic)
  }
  for(const [id,[tags,detail]] of Object.entries(devices))entry('circuit',id,id,detail,tags,'circuits DC');
  for(const [id,[title,tags,detail]] of Object.entries(topics))entry('help',id,title,detail,tags);
  for(const [id,[title,tags,detail]] of Object.entries(commands))entry('command',id,title,detail,tags);
  const itemNames=new Set(index.filter(row=>row.type==='tool'||row.type==='circuit').map(row=>row.key));
  return (query,state={})=>{
    const q=normalize(String(query??'').slice(0,200))
      .replace(/^(?:请|帮我|我想|搜索|找一个|查找|添加|怎么|如何)+/,'')
      .replace(/\bput down /g,'put ')
      .replace(/\bmore labs (tools|equipment|setups)\b/,'$1')
      .replace(/^(?:please )?build (?:me )?(?:a |an )?(.+)/,'$1 kit');
    if(!q)return [];
    const kit=/\b(?:setups?|kits?|experiment|full|complete)\b/.test(q);
    const labelA=/(mass|charge|dipper|polarizer) a$/.test(q);
    const terms=q.split(' ').filter((t,i,words)=>
      (i===words.length-1&&t==='a'&&labelA)||(!skip.has(t)&&!['how','why','full','kits','kit','setup','setups','experiment','complete'].includes(t)&&!(kit&&t==='lab'))
    ).slice(0,12);
    const phrase=terms.join(' ');
    // “Add a spring balance” is a tool request even though “spring”
    // alone can also be a question about connecting two bodies.
    const direct=itemNames.has(phrase)&&/\b(add|place|find)\b/.test(q)&&!issue.test(q);
    const topic=direct?undefined:intent(q,state);
    const hits=[],fallback=[];
    for(const item of index){
      const {type,id,title,detail}=item;
      let score=0,loose=false;
      if(type==='help'&&topic===id)score=500;
      else if(!phrase){
        if(kit&&type==='kit'&&!topic)score=10;
        else continue
      }else{
        for(const t of terms){
          const primary=relevance(t,item.words),alias=relevance(t,item.tags),related=relevance(t,item.related);
          const value=Math.max(primary*10,alias*8,related*4);
          if(Math.max(primary,alias,related)<8)loose=true;
          if(!value){score=0;break}
          score+=value
        }
        if(!score)continue;
        score/=terms.length;
        if(phrase===item.key)score+=100;
        if(type==='tool'||type==='circuit')score+=10;
        if(type==='kit'&&kit&&score>=50)score+=180;
        if(type==='circuit'&&state.workspace==='circuits')score+=6;
        if(type==='help'&&issue.test(q))score+=20;
        if(type==='command'&&(q.startsWith('open ')||id===phrase))score+=30;
        if(type==='command'&&['circuit','canvas','equipment','labs','free body','magnetic field','diagram','tools','home'].includes(phrase))score+=25;
        if(type==='circuit'&&((id==='Resistor'&&phrase==='resistance')||(id==='Voltmeter'&&phrase==='voltage')))score+=20
      }
      const hit=type==='help'?answer(id,state,q,topic===id):{type,id,title,detail};
      (loose?fallback:hits).push({...hit,score})
    }
    // Suggest typos only when literal matches failed. Otherwise a search
    // for a ramp would offer a lamp and a trampoline as well.
    return (hits.length?hits:fallback).sort((a,b)=>b.score-a.score)
  }
}
