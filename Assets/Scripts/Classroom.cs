using System;
using System.Collections.Generic;
using System.IO;
using System.Globalization;
using System.Text;
using UnityEngine;
using UnityEngine.EventSystems;
using UnityEngine.Rendering;

namespace Fieldlab
{
    public sealed partial class Classroom : MonoBehaviour
    {
        public enum Mode { Design, Running, Paused }
        public Mode mode;
        public bool Editing => mode == Mode.Design;
        public Part selected;
        public Experiment experiment;
        public Bench bench;
        public TabletopAR ar;
        public float rate = 1;
        public bool dirty = true;
        public string message;
        public float messageEnd;
        public readonly List<string> log = new List<string>();
        public const string SaveKey = "Fieldlab.design.1";
        public const float Limit = 30;
        Camera desktop;
        LabHud hud;
        Vector2 down, previous;
        Vector3 offset;
        float azimuth, elevation, distance=2, remainder;
        bool spacePressed, hand, spaceDrag;
        public int NavigationTool { get; private set; }
        public void SetNavigation(int tool) { NavigationTool=tool; dirty=true; }
        float Span => 2 * distance * Mathf.Tan(desktop.fieldOfView * Mathf.Deg2Rad * .5f);
        public string CanvasReading => "Center   X "+pan.x.ToString("0.00")+" m     Z "+pan.z.ToString("0.00")+" m     •     View height "+Span.ToString("0.00")+" m";
        bool FixedTable => !circuits && experiment.rails;
        bool pressed, dragging, lifting;
        public bool grid;
        float startLift, grabHeight;
        Vector3 pan;
        readonly List<EditState> mechanicsHistory = new List<EditState>();
        readonly List<EditState> mechanicsFuture = new List<EditState>();
        readonly List<EditState> circuitHistory = new List<EditState>();
        readonly List<EditState> circuitFuture = new List<EditState>();
        List<EditState> history => circuits ? circuitHistory : mechanicsHistory;
        List<EditState> future => circuits ? circuitFuture : mechanicsFuture;
        public bool CanUndo => history.Count>0;
        public bool CanRedo => future.Count>0;

        string Snapshot() => circuits ? JsonUtility.ToJson(circuit) : JsonUtility.ToJson(experiment);

        public void Checkpoint()
        {
            if (!Editing) return;
            Remember(Snapshot());
        }

        void Remember(string current)
        {
            if (!CanUndo || history[history.Count-1].json!=current) history.Add(new EditState(this,current));
            if (history.Count>40) history.RemoveAt(0);
            future.Clear();
        }

        public void Undo(bool forward=false)
        {
            var from=forward?future:history;
            if (!Editing || from.Count==0) return;
            StopPointer();
            (forward?history:future).Add(new EditState(this,Snapshot()));
            var stored=from[from.Count-1];
            from.RemoveAt(from.Count-1);
            ApplyState(stored);
        }

        Part held;
        SimulationMode originalMode;
        Vector3 originalGravity;
        float originalContact, originalBounce;

        void Start()
        {
            Application.targetFrameRate = 60;
            originalMode = Physics.simulationMode;
            originalGravity = Physics.gravity;
            originalContact = Physics.defaultContactOffset;
            originalBounce = Physics.bounceThreshold;
            desktop = new GameObject("Virtual camera").AddComponent<Camera>();
            desktop.tag = "MainCamera";
            desktop.backgroundColor = new Color32(231,237,242,255);
            desktop.clearFlags = CameraClearFlags.SolidColor;
            desktop.nearClipPlane = .015f;
            desktop.farClipPlane = 24;
            desktop.fieldOfView = 34;
            desktop.allowHDR = false;

            var key = new GameObject("Window light").AddComponent<Light>();
            key.type = LightType.Directional;
            key.transform.rotation = Quaternion.Euler(48, -38, 0);
            key.intensity = .82f;
            key.shadows = LightShadows.Soft;
            key.shadowBias = .015f;
            key.shadowNormalBias = .2f;
            key.shadowStrength = .52f;
            QualitySettings.shadowDistance = 5f;
            QualitySettings.shadows = ShadowQuality.All;
            QualitySettings.shadowResolution = ShadowResolution.High;
            QualitySettings.antiAliasing = 4;
            RenderSettings.ambientMode = AmbientMode.Trilight;
            RenderSettings.ambientSkyColor = new Color(.49f,.53f,.59f);
            RenderSettings.ambientEquatorColor = new Color(.47f,.5f,.54f);
            RenderSettings.ambientGroundColor = new Color(.34f,.37f,.4f);
            RenderSettings.sun = key;
            new GameObject("Input", typeof(EventSystem),typeof(StandaloneInputModule));
            bench = new Bench();
            alignment = new AlignGuides(bench.table);
            markers = new GroupMarkers(bench.table);
            Load(Experiment.Preset(Experiment.CoreLessons[0]));
            ar = gameObject.AddComponent<TabletopAR>();
            ar.Initialize(desktop, bench.table);
            hud = new LabHud(this);
            Home();
        }

        public void Home() => ViewFrom(0);

        public void ViewFrom(int axis)
        {
            azimuth = axis==3 ? -90 : axis>0 || circuits ? 0 : -14;
            elevation = axis==1 ? 89.9f : axis>1 ? 8 : circuits ? 66 : 36;
            Frame(false);
        }

        public void Focus() => Frame(GroupCount>0);

        // Frame the actual rotated geometry, including loaded bodies and the
        // current simulation poses. A pan or zoom stays put until requested.
        void Frame(bool selectionOnly)
        {
            bool found=false;
            var bounds=new Bounds();
            void Include(Vector3 center,Vector3 extents)
            {
                if (!found) bounds=new Bounds(center,extents*2);
                else { bounds.Encapsulate(center-extents); bounds.Encapsulate(center+extents); }
                found=true;
            }
            if (circuits)
            {
                foreach (var d in circuit.parts)
                    if (!selectionOnly || IsGrouped(d.id))
                        Include(new Vector3(d.x,d.Height*.5f,d.z),new Vector3(d.HalfX,d.Height*.5f,d.HalfZ));
            }
            else
            {
                if (FixedTable && !selectionOnly) Include(Vector3.zero,new Vector3(.82f,.07f,.45f));
                foreach (var p in experiment.parts)
                {
                    if (p.Link) continue;
                    if (selectionOnly && !IsGrouped(p.id) && !experiment.parts.Exists(
                        q=>q.Link && IsGrouped(q.id) && (q.a==p.id || q.b==p.id))) continue;
                    var box=new Part.Shape(p);
                    var extents=new Vector3(box.Radius(Vector3.right),box.Radius(Vector3.up),box.Radius(Vector3.forward));
                    if (!Editing && p.Moving) extents=Vector3.one*extents.magnitude;
                    Include(Editing ? box.center : bench.VisibleCenter(p),extents);
                }
            }
            if (!found) Include(Vector3.up*.05f,new Vector3(.7f,.05f,.37f));
            pan=bounds.center;
            if (!selectionOnly && !FixedTable) bounds.Encapsulate(new Vector3(pan.x,0,pan.z));
            pan=bounds.center;
            var facing=Quaternion.Euler(elevation,azimuth,0);
            var extent=bounds.extents;
            float Radius(Vector3 axis)
            {
                Vector3 v=facing*axis;
                return Mathf.Abs(v.x)*extent.x+Mathf.Abs(v.y)*extent.y+Mathf.Abs(v.z)*extent.z;
            }
            float space=hud==null ? .58f : Mathf.Max(.25f,1-(hud.Left+hud.Right)/Screen.width);
            float tan=Mathf.Tan(desktop.fieldOfView*Mathf.Deg2Rad*.5f);
            float size=Mathf.Max(Radius(Vector3.up)/.68f, Radius(Vector3.right)/(.90f*desktop.aspect*space));
            distance=Mathf.Clamp(size/tan+Radius(Vector3.forward),selectionOnly?.35f:1.1f,100000f);
            if (ar!=null && ar.IsAR) ar.WorkspaceCenter=FixedTable ? Vector3.zero : pan;
        }

        public void Zoom(float scale) { distance=Mathf.Clamp(distance/scale,.08f,100000f); }

        void PositionCamera()
        {
            var facing=Quaternion.Euler(elevation,azimuth,0);
            desktop.transform.SetPositionAndRotation(pan-facing*Vector3.forward*distance,facing);
            desktop.nearClipPlane=Mathf.Max(.001f,distance*.001f);
            desktop.farClipPlane=Mathf.Max(10,distance*8);
            // Place the optical center between the panels even for tall inclines.
            var projection=Matrix4x4.Perspective(desktop.fieldOfView,desktop.aspect,desktop.nearClipPlane,desktop.farClipPlane);
            projection.m02=(hud.Right-hud.Left)/Screen.width;
            desktop.projectionMatrix=projection;
        }

        // The grab point remains under the cursor during wheel zoom, touch
        // pinch and pan. Elevation views use a vertical plane near the horizon.
        void Navigate(Vector2 from,Vector2 to,float factor=1)
        {
            var plane=new Plane(elevation<20 ? desktop.transform.forward : Vector3.up,pan);
            var a=desktop.ScreenPointToRay(from);
            Zoom(factor);
            PositionCamera();
            var b=desktop.ScreenPointToRay(to);
            if (plane.Raycast(a,out float t) && plane.Raycast(b,out float u))
            {
                pan+=a.GetPoint(t)-b.GetPoint(u);
                pan.x=Mathf.Clamp(pan.x,-Experiment.CanvasLimit,Experiment.CanvasLimit);
                pan.z=Mathf.Clamp(pan.z,-Experiment.CanvasLimit,Experiment.CanvasLimit);
                pan.y=Mathf.Clamp(pan.y,0,100);
                PositionCamera();
            }
        }

        void Orbit(Vector2 delta)
        {
            azimuth=Mathf.Repeat(azimuth+delta.x*155/Screen.height,360);
            elevation=Mathf.Clamp(elevation-delta.y*155/Screen.height,5,89.9f);
        }

        Vector3 SpawnCenter => FixedTable ? Vector3.zero : ar.IsAR ? ar.WorkspaceCenter : pan;

        public void SetRails(bool rails)
        {
            if (rails==experiment.rails) return;
            if (rails)
            {
                foreach (var p in experiment.parts)
                {
                    if (p.Link) continue;
                    var box=new Part.Shape(p);
                    if (Mathf.Abs(box.center.x)+box.Radius(Vector3.right)>.8005f ||
                        Mathf.Abs(box.center.z)+box.Radius(Vector3.forward)>.4305f)
                    {
                        Notify("Move all pieces inside the 1.6 × 0.86 m table first.");
                        return;
                    }
                }
            }
            Checkpoint();
            experiment.rails=rails;
            bench.Arrange();
            Home();
            dirty=true;
        }

        public void Notify(string text)
        {
            message = text;
            messageEnd = Time.unscaledTime + 3.3f;
        }
        public void Load(Experiment design)
        {
            if (experiment!=null && Editing) Checkpoint();
            experiment = design;
            extraParts.Clear();
            selected = design.parts.Count == 0 ? null : design.parts[0];
            ResetTrial();
            Home();
        }
        public void ResetTrial()
        {
            if (circuits) return;
            StopPointer();
            remainder = 0;
            mode = Mode.Design;
            bench.Build(experiment, selected);
            ShowGroup();
            dirty = true;
        }
        public void Choose(Part p) => SelectPart(p,Multi);
        public Part Tracked
        {
            get
            {
                if (selected != null && selected.Moving && !selected.locked)
                {
                    var host=selected.mount==0?selected:experiment.Find(selected.mount);
                    if (host!=null && !host.locked) return host;
                }
                return experiment.parts.Find(p => p.Moving && !p.locked && p.mount == 0);
            }
        }

        public void Add(Kind kind)
        {
            if (!Editing) return;
            if (experiment.parts.Count >= Experiment.Limit) { Notify("This design holds up to 80 pieces."); return; }
            Checkpoint();
            var q = experiment.Add(kind,0,0);
            // Use a nearby open location. Tall or crowded designs can also be
            // assembled by lifting a piece in free placement mode.
            float best = float.MaxValue;
            var center=SpawnCenter;
            float ox=center.x, oz=center.z;
            if (grid) { ox=Mathf.Round(ox*100)*.01f; oz=Mathf.Round(oz*100)*.01f; }
            float sx=q.SizeX/2, sz=q.SizeZ/2;
            var occupied=new List<Rect>();
            foreach(var item in experiment.parts)
            {
                if (item==q || item.Link || item.kind==Kind.Gate) continue;
                float dx=sx+item.SizeX/2+.005f, dz=sz+item.SizeZ/2+.005f;
                occupied.Add(new Rect(item.x-dx,item.z-dz,dx*2,dz*2));
            }
            // Candidate coordinates are the view center and the outer edges
            // of existing equipment. A large piece never exhausts a local grid.
            var xs=new List<float>{ox};
            var zs=new List<float>{oz};
            foreach(var rectangle in occupied)
            {
                xs.Add(rectangle.xMin-.005f); xs.Add(rectangle.xMax+.005f);
                zs.Add(rectangle.yMin-.005f); zs.Add(rectangle.yMax+.005f);
            }
            foreach(float xa in xs)
            foreach(float zb in zs)
            {
                float a=grid ? Mathf.Round(xa*100)*.01f : xa;
                float b=grid ? Mathf.Round(zb*100)*.01f : zb;
                if (FixedTable && (Mathf.Abs(a)+sx>.8f || Mathf.Abs(b)+sz>.43f)) continue;
                if (Mathf.Abs(a)>Experiment.CanvasLimit || Mathf.Abs(b)>Experiment.CanvasLimit) continue;
                float score=(a-ox)*(a-ox)+(b-oz)*(b-oz);
                if (score>=best) continue;
                bool busy=false;
                foreach(var rectangle in occupied)
                    if(rectangle.Contains(new Vector2(a,b))) {busy=true; break;}
                if (busy) continue;
                q.x=a; q.z=b; best=score;
            }
            if (best==float.MaxValue)
            {
                q.free=true;
                q.lift=.4f; q.x=q.z=0;
                Notify("Placed above the table. Adjust the pose before running.");
            }
            extraParts.Clear();
            selected=q;
            ResetTrial();
            if (!ar.IsAR && (Mathf.Abs(q.x-pan.x)+Mathf.Abs(q.z-pan.z)>.42f*Span ||
                q.SizeX>Span || q.SizeZ>Span)) Focus();
        }

        public bool Connect(Kind kind, int a, int b)
        {
            if (!Editing || experiment.parts.Count>=Experiment.Limit) { Notify("Make room in this design first."); return false; }
            Checkpoint();
            var link=experiment.AddLink(kind,a,b);
            if (link==null) { Notify("Use two distinct endpoints, including a movable body."); return false; }
            extraParts.Clear();
            selected=link;
            ResetTrial();
            return true;
        }

        public void Remove()
        {
            if (!Editing || selected == null) return;
            Checkpoint();
            experiment.parts.RemoveAll(p => IsGrouped(p.id) || (p.Link && (IsGrouped(p.a) || IsGrouped(p.b))));
            extraParts.Clear();
            selected = null;
            ResetTrial();
        }
        public void Changed(Part p, bool model=true)
        {
            experiment.Layout(p.id);
            if (model) bench.Rebuild(p); else bench.Arrange();
            ShowGroup();
        }

        public void Place(Part p, float x, float z)
        {
            if(grid) { x=Mathf.Round(x*100)*.01f; z=Mathf.Round(z*100)*.01f; }
            experiment.Move(p,x,z);
            bench.Arrange();
            ShowGroup();
        }

        public void Turn() => RotateSelection(90);

        public void Toggle()
        {
            if (circuits || ar.TrackingLost || ar.IsPlacing) return;
            StopPointer();
            if (Editing)
            {
                var issue = experiment.Check();
                if (issue != null) { Notify(issue); return; }
                extraParts.Clear();
                markers.Hide();
                bench.Begin(experiment);
                SelectTracked();
            }
            if (bench.time >= Limit || bench.OutOfBounds) { Notify("Reset the trial to run again."); return; }
            mode = mode == Mode.Running ? Mode.Paused : Mode.Running;
            dirty = true;
        }
        void SelectTracked() { if (Tracked != null && selected?.kind!=Kind.Gate && selected?.Link!=true) SelectPart(Tracked,false); }
        public void SingleStep()
        {
            if (mode != Mode.Paused || ar.TrackingLost) return;
            for (int i=0;i<3 && !bench.OutOfBounds && bench.time < Limit;i++) bench.Advance();
            bench.Animate();
        }
        public void Save()
        {
            PlayerPrefs.SetString(SaveKey,JsonUtility.ToJson(experiment));
            PlayerPrefs.Save();
            Notify("Setup saved on this device.");
        }
        public void Restore()
        {
            if (!PlayerPrefs.HasKey(SaveKey)) { Notify("Save a setup first."); return; }
            Load(JsonUtility.FromJson<Experiment>(PlayerPrefs.GetString(SaveKey)));
        }
        public void Record()
        {
            if (Editing || Tracked == null) return;
            var p = Tracked;
            var data = bench.Read(p);
            log.Insert(0, string.Format(CultureInfo.InvariantCulture, "{0}     {1:0.00} kg     {2:0.00} s     {3:0.00} m     {4:0.00} m/s",
                p.Title, p.mass+p.payload, data.time, data.distance, bench.Peak(p)));
            if (log.Count > 30) log.RemoveAt(30);
            Notify("Reading added to the notebook.");
            dirty = true;
        }
        public void Export()
        {
            if (Editing) return;
            var csv = new StringBuilder("id,kind,total_mass_kg,time_s,speed_m_per_s,distance_m,kinetic_energy_J,x_m,y_m,z_m,vx_m_s,vy_m_s,vz_m_s,wx_rad_s,wy_rad_s,wz_rad_s\n");
            foreach (var p in experiment.parts)
            {
                if (!p.Moving || p.mount != 0 || p.locked) continue;
                foreach (var sample in bench.Readings(p))
                    csv.AppendFormat(CultureInfo.InvariantCulture,"{0},{1},{2:F3},{3:F5},{4:F5},{5:F5},{6:F5},{7:F5},{8:F5},{9:F5},{10:F5},{11:F5},{12:F5},{13:F5},{14:F5},{15:F5}\n",
                        p.id,p.kind,p.mass+p.payload,sample.time,sample.speed,sample.distance,sample.energy,
                        sample.position.x,sample.position.y,sample.position.z,
                        sample.velocity.x,sample.velocity.y,sample.velocity.z,
                        sample.angularVelocity.x,sample.angularVelocity.y,sample.angularVelocity.z);
            }
            SaveCsv("Fieldlab",csv);
        }

        void SaveCsv(string prefix, StringBuilder csv)
        {
            try
            {
                var path = Path.Combine(Application.persistentDataPath,prefix+"-"+DateTime.Now.ToString("yyyyMMdd-HHmmss-fff")+".csv");
                File.WriteAllText(path,csv.ToString());
                Debug.Log("Measurements saved to " + path);
                Notify("Saved CSV to " + Path.GetFileName(path));
            }
            catch (Exception ex) { Notify("Could not save data. " + ex.Message); }
        }

        void Update()
        {
            if (ar.TrackingLost && mode == Mode.Running) { mode = Mode.Paused; dirty = true; }
            if (mode == Mode.Running)
            {
                remainder += Mathf.Min(Time.unscaledDeltaTime,.1f) * rate;
                while (remainder >= Bench.Step && !bench.OutOfBounds && bench.time < Limit)
                {
                    remainder -= Bench.Step;
                    bench.Advance();
                }
                bench.Animate();
                if(bench.OutOfBounds) { mode=Mode.Paused; dirty=true; Notify("A body left the lab. Reset to try again."); }
                else if (bench.time >= Limit) { mode = Mode.Paused; dirty = true; Notify("30 seconds recorded. Reset for another trial."); }
            }
            if (!ar.IsAR)
            {
                PositionCamera();
                ar.WorkspaceCenter=FixedTable ? Vector3.zero : pan;
            }
            bench.UpdateFloor(ar.IsAR ? ar.WorkspaceCenter : pan,Span,ar.IsAR);
            if (!ar.IsPlacing && !ar.TrackingLost && !hud.Modal)
                HandlePointer();
            else if (pressed) StopPointer();
        }

        void LateUpdate() { hud.Refresh(); }

        Vector3 TablePoint(Vector2 pixel)
        {
            var ray=ar.View.ScreenPointToRay(pixel);
            // Grab at body height to support precise horizontal translations
            // even with a large initial lift.
            float height=held==null ? .02f : grabHeight;
            var plane=new Plane(bench.table.up,bench.table.position+height*bench.table.up);
            if (plane.Raycast(ray,out float t)) return bench.table.InverseTransformPoint(ray.GetPoint(t));
            return (held!=null ? held.Position : heldDevice!=null ? new Vector3(heldDevice.x,0,heldDevice.z) : SpawnCenter)-offset;
        }
        void StopPointer()
        {
            if(corner!=null && corner.saved) dirty=true;
            corner=null;
            pressed = dragging = lifting = hand = false;
            held = null;
            heldDevice = null;
            touchedTerminal = touchedWire = -1;
            groupDrag = null;
            circuitArt?.HidePreview();
            alignment?.Hide();
        }

        void HandlePointer()
        {
            bool ctrl=Input.GetKey(KeyCode.LeftControl)||Input.GetKey(KeyCode.RightControl)||Input.GetKey(KeyCode.LeftCommand)||Input.GetKey(KeyCode.RightCommand);
            bool shift=Input.GetKey(KeyCode.LeftShift)||Input.GetKey(KeyCode.RightShift);
            if (Editing && ctrl && Input.GetKeyDown(KeyCode.Z)) Undo(shift);
            if (Editing && ctrl && Input.GetKeyDown(KeyCode.Y)) Undo(true);
            if (Input.GetKeyDown(KeyCode.Escape))
            {
                if (corner!=null)
                {
                    if(corner.saved) Undo();
                    else StopPointer();
                }
                else if (NavigationTool!=0) SetNavigation(0);
                else ClearGroup();
                return;
            }
            // Do not switch targets, zoom or reorient the camera mid-resize.
            if (corner!=null)
            {
                if (Input.touchCount>1 || Input.GetMouseButton(1) || Input.GetMouseButton(2))
                    StopPointer();
                else
                {
                    bool onScreen=Input.touchCount==1;
                    var contact=onScreen ? Input.GetTouch(0) : default;
                    if(onScreen && contact.phase==TouchPhase.Canceled) { StopPointer(); return; }
                    Vector2 point=onScreen ? contact.position : (Vector2)Input.mousePosition;
                    float drift=onScreen ? Mathf.Clamp(Screen.dpi*.025f,5f,16f) : 3f;
                    if ((down-point).sqrMagnitude>drift*drift) dragging=true;
                    if (dragging) DragCorner(point);
                    if (onScreen ? contact.phase==TouchPhase.Ended : !Input.GetMouseButton(0)) StopPointer();
                }
                return;
            }
            if (!ctrl && !ar.IsAR)
            {
                if (Input.GetKeyDown(KeyCode.Home) || Input.GetKeyDown(KeyCode.Alpha0)) Home();
                if (Input.GetKeyDown(KeyCode.H)) SetNavigation(1);
                if (Input.GetKeyDown(KeyCode.V)) SetNavigation(0);
                if (Input.GetKeyDown(KeyCode.O)) SetNavigation(2);
            }
            if (Input.GetKeyDown(KeyCode.F)) Focus();
            if (Input.GetKeyDown(KeyCode.G)) ToggleGuides();
            if (Input.GetKeyDown(KeyCode.Space)) {spacePressed=true;spaceDrag=false;}
            if (spacePressed && Input.GetKeyUp(KeyCode.Space))
            {
                if (!spaceDrag) { if (circuits) FlipSwitch(); else Toggle(); }
                spacePressed=false;
            }
            if (!ctrl && Input.GetKeyDown(KeyCode.Z)) hud.TogglePanels();
            if (!ctrl && Input.GetKeyDown(KeyCode.B)) { grid=!grid; dirty=true; }
            if (Editing)
            {
                if (ctrl && Input.GetKeyDown(KeyCode.D)) Duplicate();
                if (Input.GetKeyDown(KeyCode.R)) Turn();
                if (Input.GetKeyDown(KeyCode.LeftBracket)) RotateSelection(shift ? -1 : -15);
                if (Input.GetKeyDown(KeyCode.RightBracket)) RotateSelection(shift ? 1 : 15);
                float step=shift ? .1f : .01f;
                if (Input.GetKeyDown(KeyCode.RightArrow)) Nudge(step,0);
                if (Input.GetKeyDown(KeyCode.LeftArrow)) Nudge(-step,0);
                if (Input.GetKeyDown(KeyCode.UpArrow)) Nudge(0,step);
                if (Input.GetKeyDown(KeyCode.DownArrow)) Nudge(0,-step);
                if (Input.GetKeyDown(KeyCode.Delete) || Input.GetKeyDown(KeyCode.Backspace))
                {
                    if(circuits) DeleteDevice(); else Remove();
                }
            }
            else if (Input.GetKeyDown(KeyCode.R)) ResetTrial();
            if (!ar.IsAR && Input.touchCount==0 && (Input.GetMouseButton(1)||Input.GetMouseButton(2)))
            {
                if (pressed) StopPointer();
                Vector2 current=Input.mousePosition;
                if (hud.Covers(current)) { previous=current; return; }
                if(!Input.GetMouseButtonDown(1) && !Input.GetMouseButtonDown(2))
                {
                    if(Input.GetMouseButton(1)) Orbit(current-previous);
                    else Navigate(previous,current);
                }
                previous=current;
                return;
            }
            if (Input.touchCount > 1)
            {
                if (pressed) StopPointer();
                if (!ar.IsAR)
                {
                    var a=Input.GetTouch(0); var b=Input.GetTouch(1);
                    if (hud.Covers(a.position) || hud.Covers(b.position)) return;
                    var d=a.position-b.position;
                    Vector2 center=(a.position+b.position)*.5f;
                    if (d.magnitude > 15) Navigate(center-(a.deltaPosition+b.deltaPosition)*.5f,center,
                        d.magnitude/Mathf.Max(1,(d-a.deltaPosition+b.deltaPosition).magnitude));
                }
                return;
            }
            bool touch=Input.touchCount == 1;
            Touch finger = touch ? Input.GetTouch(0) : default;
            Vector2 pixel = touch ? finger.position : (Vector2)Input.mousePosition;
            // Raycast at the current pointer rather than relying on last frame's
            // event result when the pointer moves from the canvas onto a list.
            if (!ar.IsAR && !touch && Input.mouseScrollDelta.y!=0 && !hud.Covers(pixel))
                Navigate(pixel,pixel,Mathf.Pow(1.12f,Input.mouseScrollDelta.y));
            bool start = touch ? finger.phase == TouchPhase.Began : Input.GetMouseButtonDown(0);
            if (touch && finger.phase==TouchPhase.Canceled) { StopPointer(); return; }
            bool stop = touch ? finger.phase == TouchPhase.Ended : Input.GetMouseButtonUp(0);
            if (start)
            {
                pressed = !hud.Covers(pixel);
                if (!pressed) return;
                down = previous = pixel;
                dragging = false;
                additivePress = Multi;
                lifting = !circuits && (Input.GetKey(KeyCode.LeftAlt) || Input.GetKey(KeyCode.RightAlt));
                var ray = ar.View.ScreenPointToRay(pixel);
                hand=!ar.IsAR && (Input.GetKey(KeyCode.Space) || NavigationTool!=0);
                spaceDrag|=hand;
                offset=Vector3.zero;
                if (!hand)
                {
                    if (circuits) StartDeviceDrag(ray,pixel);
                    else held = bench.Hit(ray);
                    if (CanResize && touchedWire<0 && hud.ResizeCorner(pixel,touch,out int index))
                    {
                        corner=new CornerDrag(this,index,ray);
                        held=null;
                        heldDevice=null;
                        return;
                    }
                }
                if (held != null)
                {
                    startLift=held.lift;
                    grabHeight=held.Center.y;
                    offset = held.Position - TablePoint(pixel);
                }
            }
            if (!pressed) return;
            // Allow about 1 mm of finger drift when tapping terminals on a phone.
            float threshold = touch ? Mathf.Clamp(Screen.dpi * .04f, 8f, 24f) : 5f;
            if (!dragging && (pixel-down).sqrMagnitude > threshold * threshold)
            {
                dragging=true;
                BeginDrag();
            }
            if (dragging && circuits && heldDevice!=null)
            {
                if (touchedTerminal < 0) MoveDevice(TablePoint(pixel)+offset);
                else circuitArt.PreviewWire(touchedTerminal,ar.View.ScreenPointToRay(pixel));
            }
            else if (dragging && held != null && (!held.Link || groupDrag != null) && Editing)
            {
                if (lifting)
                {
                    held.lift=Mathf.Clamp(startLift+(pixel.y-down.y)*(ar.IsAR ? 1.6f : Span)/Screen.height,0,Experiment.MaxLift);
                    Changed(held,false);
                }
                else
                {
                    var goal = TablePoint(pixel) + offset;
                    if (groupDrag == null) Place(held,goal.x,goal.z);
                    else
                    {
                        groupDrag.Move(goal.x,goal.z,grid);
                        bench.Arrange();
                        ShowGroup();
                    }
                }
                ShowGuides(held.id, held.Center.x, held.y, held.Center.z);
            }
            else if (dragging && !ar.IsAR)
            {
                if (NavigationTool==2 && !Input.GetKey(KeyCode.Space)) Orbit(pixel-previous);
                else Navigate(previous,pixel);
            }
            previous = pixel;
            if (stop || (!touch && !Input.GetMouseButton(0)))
            {
                if (!hand && circuits) EndDeviceDrag(pixel);
                else if (!hand && !dragging) SelectPart(held,additivePress);
                if (held != null && Editing) dirty = true;
                StopPointer();
            }
        }

        void OnApplicationPause(bool paused)
        {
            if (paused) StopPointer();
            if (paused && mode == Mode.Running) { mode=Mode.Paused; dirty=true; }
        }
        void OnDestroy()
        {
            if (bench == null) return;
            Physics.simulationMode = originalMode;
            Physics.gravity = originalGravity;
            Physics.defaultContactOffset = originalContact;
            Physics.bounceThreshold = originalBounce;
            circuitArt?.Clear();
            bench.Dispose();
        }
    }
}
