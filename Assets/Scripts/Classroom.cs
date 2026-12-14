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
        float azimuth, elevation, zoom, remainder;
        bool pressed, dragging, lifting;
        public bool grid;
        float startLift;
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
            Load(Experiment.Preset(12));
            ar = gameObject.AddComponent<TabletopAR>();
            ar.Initialize(desktop, bench.table);
            hud = new LabHud(this);
            Home();
        }

        public void Home() { azimuth = circuits ? 0 : -14; elevation = circuits ? 66 : 36; zoom = 1; pan = Vector3.zero; }
        public void ViewFrom(int axis)
        {
            Home();
            if (axis>0) { elevation=axis==1?89.9f:6; azimuth=axis==3?-90:0; }
        }
        public void Zoom(float scale) { zoom = Mathf.Clamp(zoom * scale,.38f,5f); }

        void PositionCamera()
        {
            // Keep the full bench between the palette and inspector, including on tablets.
            float space = Mathf.Max(.36f, 1 - (hud.Left + hud.Right) / Screen.width);
            float top=.18f;
            if (!circuits)
                foreach (var part in experiment.parts)
                    if (!part.Link) top=Mathf.Max(top,part.y+part.Height*part.scale);
            float rise=Mathf.Clamp(top-.24f,0,2);
            float fit = Mathf.Max(1.16f+rise, 1.97f / (desktop.aspect * space));
            float distance = fit / (2 * Mathf.Tan(desktop.fieldOfView * Mathf.Deg2Rad * .5f)) / zoom + .31f;
            var facing = Quaternion.Euler(elevation,azimuth,0);
            var target = new Vector3(0,.05f+rise*.48f,0)+pan;
            target += facing * Vector3.right * ((hud.Right - hud.Left) * desktop.aspect * distance *
                Mathf.Tan(desktop.fieldOfView * Mathf.Deg2Rad * .5f) / Screen.width);
            desktop.transform.SetPositionAndRotation(target - facing * Vector3.forward * distance, facing);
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
            Home();
            extraParts.Clear();
            selected = design.parts.Count == 0 ? null : design.parts[0];
            ResetTrial();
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

        public void Add(Kind kind, Part copy = null)
        {
            if (!Editing) return;
            if (experiment.parts.Count >= Experiment.Limit) { Notify("This design holds up to 80 pieces."); return; }
            Checkpoint();
            var q = experiment.Add(kind,0,0);
            if (copy != null)
            {
                int id = q.id;
                q = copy.Copy();
                q.id=id;
                q.mount=q.support=0; q.pitch=q.tilt;
                q.payload=0;
                experiment.parts[experiment.parts.Count-1]=q;
            }
            // Use a nearby open location. Tall or crowded designs can also be
            // assembled by lifting a piece in free placement mode.
            float best = float.MaxValue;
            float ox = copy?.x ?? 0, oz = copy?.z ?? -.15f;
            float sx=q.SizeX/2, sz=q.SizeZ/2;
            var occupied=new List<Rect>();
            foreach(var item in experiment.parts)
            {
                if (item==q || item.Link || item.kind==Kind.Gate) continue;
                float dx=sx+item.SizeX/2+.005f, dz=sz+item.SizeZ/2+.005f;
                occupied.Add(new Rect(item.x-dx,item.z-dz,dx*2,dz*2));
            }
            for (int i=-39;i<=39;i++)
            for (int j=-21;j<=21;j++)
            {
                float a=i*.02f, b=j*.02f;
                if (Mathf.Abs(a)+sx>.8f || Mathf.Abs(b)+sz>.43f) continue;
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

        public void Turn()
        {
            if (selected==null || selected.Link || !Editing) return;
            Checkpoint();
            int amount=experiment.Find(selected.support)?.kind==Kind.Ramp ? 180:90;
            selected.yaw=(selected.yaw+amount)%360;
            Changed(selected,false);
            dirty = true;
        }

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
            if (!ar.IsAR) PositionCamera();
            if (!ar.IsPlacing && !ar.TrackingLost && !hud.Modal)
                HandlePointer();
            else if (pressed) StopPointer();
        }

        void LateUpdate() { hud.Refresh(); }

        Vector3 TablePoint(Vector2 pixel)
        {
            var ray = ar.View.ScreenPointToRay(pixel);
            var plane = new Plane(bench.table.up,bench.table.position);
            return plane.Raycast(ray,out float t) ? bench.table.InverseTransformPoint(ray.GetPoint(t)) : Vector3.zero;
        }
        void StopPointer()
        {
            pressed = dragging = lifting = false;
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
            if (Input.GetKeyDown(KeyCode.Escape)) { ClearGroup(); return; }
            if (circuits) CircuitShortcuts();
            else
            {
                if (Input.GetKeyDown(KeyCode.Space)) Toggle();
                if (Input.GetKeyDown(KeyCode.R)) ResetTrial();
                if (Editing && Input.GetKeyDown(KeyCode.Delete)) Remove();
                if (Editing && ctrl && selected!=null && !selected.Link && Input.GetKeyDown(KeyCode.D)) Add(selected.kind,selected);
            }
            if (!ar.IsAR && Input.GetMouseButton(1))
            {
                if (pressed) StopPointer();
                Vector2 current=Input.mousePosition;
                if(!Input.GetMouseButtonDown(1))
                {
                    Vector2 diff=(previous-current)*(1.8f/Screen.height/zoom);
                    pan+=desktop.transform.right*diff.x+desktop.transform.up*diff.y;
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
                    var d=a.position-b.position;
                    if (d.magnitude > 15) Zoom(d.magnitude/Mathf.Max(1,(d-a.deltaPosition+b.deltaPosition).magnitude));
                }
                return;
            }
            bool touch=Input.touchCount == 1;
            Touch finger = touch ? Input.GetTouch(0) : default;
            Vector2 pixel = touch ? finger.position : (Vector2)Input.mousePosition;
            bool over = EventSystem.current && (touch ? EventSystem.current.IsPointerOverGameObject(finger.fingerId) :
                EventSystem.current.IsPointerOverGameObject());
            if (!ar.IsAR && !over && !touch) Zoom(Mathf.Pow(1.12f,Input.mouseScrollDelta.y));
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
                if (circuits) StartDeviceDrag(ray,pixel);
                else held = bench.Hit(ray);
                if (held != null)
                {
                    startLift=held.lift;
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
                    held.lift=Mathf.Clamp(startLift+(pixel.y-down.y)*1.6f/Screen.height/zoom,0,1.5f);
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
                Vector2 delta = (pixel - previous) * (155f/Screen.height);
                azimuth += delta.x;
                elevation = Mathf.Clamp(elevation - delta.y,5,89.9f);
            }
            previous = pixel;
            if (stop || (!touch && !Input.GetMouseButton(0)))
            {
                if (circuits) EndDeviceDrag(pixel);
                else if (!dragging) SelectPart(held,additivePress);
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
