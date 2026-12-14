using System;
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.UI;
using Object = UnityEngine.Object;

namespace Fieldlab
{
    // A retained overlay in landscape design units. Only structural changes
    // rebuild panels. Measurement labels and the plot update in place.
    public sealed partial class LabHud
    {
        readonly Classroom lab;
        readonly RectTransform root;
        readonly Canvas canvas;
        readonly Font regular = Resources.Load<Font>("InterText");
        readonly Font bold = Resources.Load<Font>("InterBold");
        readonly List<Action> bindings = new List<Action>();
        static readonly Color Ink=C(0x162a43), Sub=C(0x5b6e84), Blue=C(0x235deb), Pale=C(0xe9f0ff),
            Bg=C(0xf1f5f9), Line=C(0xdde5ed), White=Color.white, Danger=C(0xc2454b), Teal=C(0x007970);
        static Color C(int c) => new Color32((byte)(c>>16),(byte)(c>>8),(byte)c,255);
        readonly Sprite round;
        Rect safe;
        RectTransform layer;
        string modal="";
        int page;
        bool placing, lost, isAR, hasPose;
        float w,h,scale;
        bool fold;
        public bool Modal => modal.Length > 0;
        public float Left => (lab.circuits || lab.Editing ? 202 : 130) * scale + safe.x;
        public float Right => (fold ? 65 : 316) * scale + (Screen.width - safe.xMax);
        readonly List<UnityEngine.EventSystems.RaycastResult> hits = new List<UnityEngine.EventSystems.RaycastResult>();
        public bool Covers(Vector2 pixel)
        {
            if (Modal) return true;
            var events=UnityEngine.EventSystems.EventSystem.current;
            if (!events) return false;
            events.RaycastAll(new UnityEngine.EventSystems.PointerEventData(events){position=pixel},hits);
            bool over=hits.Count>0;
            hits.Clear();
            return over;
        }

        public LabHud(Classroom lab)
        {
            this.lab=lab;
            canvas=new GameObject("Lab controls",typeof(RectTransform),typeof(Canvas),typeof(GraphicRaycaster)).GetComponent<Canvas>();
            canvas.renderMode=RenderMode.ScreenSpaceOverlay;
            root=new GameObject("Safe area",typeof(RectTransform)).GetComponent<RectTransform>();
            root.SetParent(canvas.transform,false);
            root.anchorMax=root.anchorMin=root.pivot=Vector2.up;
            var t=new Texture2D(48,48,TextureFormat.RGBA32,false);
            for(int x=0;x<48;x++) for(int y=0;y<48;y++)
                t.SetPixel(x,y,new Color(1,1,1,Mathf.Clamp01(24-(new Vector2(x-23.5f,y-23.5f)).magnitude)));
            t.wrapMode=TextureWrapMode.Clamp;
            t.Apply();
            round=Sprite.Create(t,new Rect(0,0,48,48),Vector2.one*.5f,100,0,SpriteMeshType.FullRect,Vector4.one*23);
            Refresh();
        }

        RectTransform Node(string name,float x,float y,float width,float height, Transform parent=null)
        {
            var t=new GameObject(name,typeof(RectTransform)).GetComponent<RectTransform>();
            t.SetParent(parent?parent:layer,false);
            t.pivot=t.anchorMin=t.anchorMax=Vector2.up;
            t.sizeDelta=new Vector2(width,height);
            t.anchoredPosition=new Vector2(x,-y);
            return t;
        }
        Image Area(float x,float y,float width,float height, Color color, float radius=0, bool hit=false, Transform parent=null)
        {
            var r=Node("Surface",x,y,width,height,parent).gameObject.AddComponent<Image>();
            r.color=color;
            r.raycastTarget=hit;
            if(radius>0)
            {
                r.sprite=round;
                r.type=Image.Type.Sliced;
                r.pixelsPerUnitMultiplier=23/radius;
            }
            return r;
        }
        void Panel(float x,float y,float width,float height)
        {
            Area(x-1,y+2,width+2,height+2,new Color(.08f,.17f,.29f,.09f),17);
            Area(x,y,width,height,White,16,true);
        }
        Text Label(string text, float x,float y,float width,float height,int size,Color color,bool strong=false,TextAnchor align=TextAnchor.MiddleLeft)
        {
            var l=Node("Label",x,y,width,height).gameObject.AddComponent<Text>();
            l.font=strong?bold:regular;
            l.fontSize=size;
            l.color=color;
            l.raycastTarget=false;
            l.alignment=align;
            l.verticalOverflow=VerticalWrapMode.Overflow;
            l.supportRichText=false;
            l.text=text;
            return l;
        }
        void Bind(Text l, Func<string> value)
        {
            l.text=value();
            bindings.Add(()=> { var s=value(); if (l.text!=s) l.text=s; });
        }
        void Icon(string name,float x,float y,float width,float height,Color tint)
        {
            var i=Node(name,x,y,width,height).gameObject.AddComponent<RawImage>();
            i.texture=Resources.Load<Texture2D>("Icons/"+name);
            i.raycastTarget=false; i.color=tint;
        }
        Button Button(float x,float y,float width,float height,string title,string icon,Action click,Color bg,Color fg,int size=15)
        {
            var image=Area(x,y,width,height,bg,10,true);
            var b=image.gameObject.AddComponent<Button>();
            b.targetGraphic=image;
            var c=b.colors;
            c.highlightedColor=new Color(.94f,.97f,1);
            c.pressedColor=new Color(.82f,.88f,.97f);
            b.colors=c;
            b.navigation=new Navigation{mode=Navigation.Mode.None};
            b.onClick.AddListener(()=>click());
            if(!string.IsNullOrEmpty(icon))
                Icon(icon,title==""?x+(width-20)/2:x+13,y+(height-20)/2,20,20,fg);
            if(title!="")
            {
                float pad=string.IsNullOrEmpty(icon)?0:27;
                Label(title,x+pad,y,width-pad,height,size,fg,true,TextAnchor.MiddleCenter);
            }
            return b;
        }

        void Slider(float x,float y,string name,string unit,float min,float max,float step,Func<float> get,Action<float> change)
        {
            Label(name,x,y,155,23,15,Ink,true);
            var value=Label("",x+130,y,120,23,15,Blue,true,TextAnchor.MiddleRight);
            Bind(value,()=>get().ToString(step>=1?"0":step<.01f?"0.000":"0.00")+unit);
            var track=Area(x-4,y+21,258,36,Color.clear,0,true);
            var rail=Area(4,15,250,6,Line,3,false,track.transform);
            var fill=Area(0,0,250,6,Blue,3,false,rail.transform);
            var path=Node("Handle area",4,0,250,36,track.transform);
            var thumb=Area(0,0,19,19,Blue,9,false,path);
            thumb.rectTransform.pivot=Vector2.one*.5f;
            thumb.rectTransform.sizeDelta=new Vector2(19,-17);
            var slider=track.gameObject.AddComponent<Slider>();
            slider.targetGraphic=thumb;
            slider.handleRect=thumb.rectTransform;
            slider.fillRect=fill.rectTransform;
            fill.rectTransform.sizeDelta=Vector2.zero;
            slider.minValue=0;
            slider.maxValue=Mathf.Round((max-min)/step);
            slider.wholeNumbers=true;
            slider.value=(get()-min)/step;
            bool started=false;
            slider.navigation=new Navigation{mode=Navigation.Mode.None};
            slider.onValueChanged.AddListener(v=>{
                if (!started) { lab.Checkpoint(); started=true; }
                change(Mathf.Round((min+v*step)*1000)/1000);
            });
            // Rebuild readouts after release, without interrupting the dragged slider.
            var events=track.gameObject.AddComponent<UnityEngine.EventSystems.EventTrigger>();
            var end=new UnityEngine.EventSystems.EventTrigger.Entry{eventID=UnityEngine.EventSystems.EventTriggerType.PointerUp};
            end.callback.AddListener(_=>{if (started) lab.dirty=true;});
            events.triggers.Add(end);
        }

        public void Refresh()
        {
            if(Modal && Input.GetKeyDown(KeyCode.Escape)) Open("");
            var ar=lab.ar;
            if (lab.dirty || Screen.safeArea!=safe || placing!=ar.IsPlacing || isAR!=ar.IsAR || lost!=ar.TrackingLost || hasPose!=ar.HasPose)
            {
                safe=Screen.safeArea;
                placing=ar.IsPlacing; isAR=ar.IsAR; lost=ar.TrackingLost; hasPose=ar.HasPose;
                scale=Mathf.Max(.1f,Mathf.Min(safe.width/1140, safe.height/680));
                canvas.scaleFactor=scale;
                w=safe.width/scale; h=safe.height/scale;
                root.anchoredPosition=new Vector2(safe.x/scale,(safe.yMax-Screen.height)/scale);
                root.sizeDelta=new Vector2(w,h);
                if(layer){layer.gameObject.SetActive(false); Object.Destroy(layer.gameObject);}
                layer=Node("Lab",0,0,w,h,root);
                bindings.Clear();
                lab.dirty=false;
                if (placing) Placement();
                else if (lab.circuits) CircuitMain();
                else Main();
                if(Modal) Dialog();
                // Leave bottom controls tappable on the narrowest landscape phones.
                float nx=(w-478)/2 - (placing || Modal ? 0 : 38);
                float ny=placing || Modal ? 8 : (ShowingGroup ? 151 : 86);
                var notice=Area(nx,ny,478,47,Ink,12);
                var label=Label("",nx+6,ny,466,47,15,White,true,TextAnchor.MiddleCenter);
                bindings.Add(()=>{
                    string s=lost ? lab.ar.Status : Time.unscaledTime<lab.messageEnd ? lab.message : "";
                    notice.enabled=label.enabled=!string.IsNullOrEmpty(s);
                    label.text=s;
                });
            }
            foreach(var update in bindings) update();
        }

        void Open(string dialog)
        {
            if (!lab.circuits && dialog!="" && lab.mode==Classroom.Mode.Running) lab.Toggle();
            modal=dialog; page=0; lab.dirty=true;
        }
        void Placement()
        {
            var ar=lab.ar;
            Icon("Crosshair",(Screen.width*.5f-safe.x)/scale-22,(safe.yMax-Screen.height*.5f)/scale-22,44,44,hasPose?C(0x45ffca):White);
            Panel(w/2-296,h-153,592,132);
            Bind(Label("",w/2-284,h-145,568,48,18,Ink,true,TextAnchor.MiddleCenter),()=>ar.Status);
            Button(w/2-262,h-88,246,49,"Virtual table","Box",ar.DesktopMode,Bg,Ink);
            Button(w/2+16,h-88,246,49,"Place lab","ScanLine",ar.Place,hasPose?Blue:Line,hasPose?White:Sub).interactable=hasPose;
        }

        void WorkspaceHeader()
        {
            Area(0,0,w,73,White,0,true);
            Icon("brand",16,15,42,42,White);
            Label("Fieldlab",68,8,106,34,24,Ink,true);
            Label(lab.circuits?"CIRCUITS":"MECHANICS",69,39,106,22,12,Teal,true);
            Button(176,14,130,45,lab.circuits?"Mechanics":"Circuits",lab.circuits?"Box":"Component",()=>{
                modal=""; page=0; fold=false;
                lab.SwapLab();
            },Teal,White,15);
        }

        void Main()
        {
            bool editing=lab.Editing;
            bool running=lab.mode==Classroom.Mode.Running;
            WorkspaceHeader();
            Button(315,15,181,43,Experiment.Names[lab.experiment.lesson],"BookOpen",()=>Open("Experiments"),Bg,Ink,14);
            float start=Mathf.Max(510,w/2-(lab.mode==Classroom.Mode.Paused?145:119));
            Button(start,14,44,45,"","RotateCcw",lab.ResetTrial,Bg,Ink);
            Button(start+52,14,115,45,running?"Pause":editing?"Run":"Resume",running?"Pause":"Play",lab.Toggle,Blue,White,16);
            Button(start+175,14,68,45,lab.rate.ToString("0.##")+"x","",()=>{
                lab.rate=lab.rate==1?.5f:lab.rate==.5f?.25f:1; lab.dirty=true;
            },Bg,Ink);
            if(lab.mode==Classroom.Mode.Paused)
                Button(start+251,14,44,45,"","StepForward",lab.SingleStep,Pale,Blue);
            Button(w-316,15,134,43,"Notebook","NotebookText",()=>Open("Notebook"),Bg,Ink);
            Button(w-173,15,45,43,"","Save",()=>Open("My setup"),Bg,Ink);
            Button(w-119,15,45,43,"","Settings2",()=>Open("Environment"),Bg,Ink);
            Button(w-65,15,45,43,"","CircleHelp",()=>Open("How to use Fieldlab"),Bg,Ink);

            if (editing) Toolbox();
            else
            {
                Panel(16,91,106,456);
                Label("TRACK",16,101,106,29,13,Sub,true,TextAnchor.MiddleCenter);
                var bodies=lab.experiment.parts.FindAll(p=>p.Moving && !p.locked && p.mount==0);
                int first=Mathf.Max(0,bodies.IndexOf(lab.Tracked))/5*5;
                for(int i=first;i<Mathf.Min(first+5,bodies.Count);i++)
                {
                    var p=bodies[i];
                    float y=134+(i-first)*81;
                    Button(23,y,92,78,"","",()=>lab.Choose(p),p==lab.Tracked?Pale:White,Ink);
                    Icon(p.kind.ToString(),36,y+3,66,46,White);
                    Label(p.Title,18,y+49,102,25,14,Ink,true,TextAnchor.MiddleCenter);
                }
                if (bodies.Count>5) Button(16,555,106,42,"Next","ChevronRight",()=>lab.Choose(bodies[first+5>=bodies.Count?0:first+5]),White,Ink);
            }
            ViewControls(editing);
            if (!editing) Button(132,91,147,43,"All pieces","Layers3",()=>Open("Pieces"),White,Ink);
            if (fold) Button(w-65,91,49,49,"","SlidersHorizontal",()=>{fold=false; lab.dirty=true;},White,Ink);
            else Inspector(w-302);
        }

        // Both benches use the same orbit views, placement controls and alignment aids.
        void ViewControls(bool editable)
        {
            bool compact=editable && Application.isMobilePlatform && w<1280;
            float cursor=16;
            if(!isAR)
            {
                float pitch=compact?44:52;
                Panel(cursor,h-67,3*pitch+5,50);
                Button(cursor+4,h-63,pitch-3,42,"","Minus",()=>lab.Zoom(.84f),White,Ink);
                Button(cursor+4+pitch,h-63,pitch-3,42,"","Focus",lab.Home,White,Ink);
                Button(cursor+4+pitch*2,h-63,pitch-3,42,"","Plus",()=>lab.Zoom(1.19f),White,Ink);
                cursor+=3*pitch+13;
                Button(cursor,h-67,compact?72:92,50,"View",compact?"":"Orbit",()=>Open("Camera"),White,Ink,14);
                cursor+=compact?80:100;
            }
            if(editable)
            {
                if(Application.isMobilePlatform)
                {
                    float width=isAR?144:compact?86:118;
                    Button(cursor,h-67,width,50,isAR?"Place again":"AR view",compact&&!isAR?"":"ScanLine",lab.ar.StartPlacement,White,Ink,14);
                    cursor+=width+8;
                }
                if(isAR)
                {
                    Button(cursor,h-67,164,50,"Virtual table","Box",lab.ar.DesktopMode,White,Ink);
                    cursor+=172;
                }
                Button(cursor,h-67,compact?100:122,50,lab.guides?"Guides on":"Guides off",compact?"":"Guides",lab.ToggleGuides,
                    lab.guides?Pale:White,lab.guides?Blue:Sub,14);
                cursor+=compact?108:130;
                Button(cursor,h-67,compact?84:115,50,lab.grid?"Grid 1 cm":"Grid off",compact?"":"Grid3X3",()=>{
                    lab.grid=!lab.grid; lab.dirty=true;
                },lab.grid?Pale:White,lab.grid?Blue:Sub,14);
                cursor+=compact?92:123;
                MultiToggle(cursor,h-67,compact?138:150,50);
                cursor+=compact?146:158;
                if(ShowingGroup) SelectionBar();
            }
            Button(cursor,h-67,124,50,"Diagram",lab.circuits?"Component":"Axis3D",()=>Open("Diagram"),Ink,White,14);
        }

        bool ShowingGroup => (lab.circuits || lab.Editing) && (lab.Additive || lab.GroupCount>1);
        bool AddToSelection => lab.Additive || Input.GetKey(KeyCode.LeftShift) || Input.GetKey(KeyCode.RightShift);

        void MultiToggle(float x,float y,float width,float height)
        {
            string title=lab.Additive?"Multi on":"Multi-select";
            Button(x,y,width,height,title,lab.Additive?"Check":"Layers3",()=>{
                lab.Additive=!lab.Additive;
                if(lab.circuits && lab.Additive && lab.terminal>=0) lab.Wire(-1);
                lab.dirty=true;
            },lab.Additive?Blue:White,lab.Additive?White:Ink,14);
        }

        void SelectionBar()
        {
            // Keep the entire property inspector available for the primary item.
            // The action bar identifies which operations affect everyone.
            int count=lab.GroupCount;
            float center=(w+202-(fold?65:316))*.5f;
            float x=center-252;
            Panel(x,86,504,57);
            Label(count+" selected",x+15,89,252,26,16,Blue,true);
            string hint=count>1?"Drag a member to move the group.":"Tap items to add or remove them.";
            Label(hint,x+15,114,252,22,13,Sub);
            Button(x+271,94,88,41,"Clear","",()=>{
                lab.Additive=false; lab.ClearGroup(); lab.dirty=true;
            },Bg,Ink,14);
            Button(x+366,94,130,41,"Delete "+count,"Trash2",()=>{
                if(lab.circuits) lab.DeleteDevice();
                else lab.Remove();
            },Blush,Danger,14).interactable=count>0;
        }

        void SelectedTitle(string title,float x,float width)
        {
            if(lab.GroupCount>1)
            {
                Label(title,x,97,width,27,17,Ink,true);
                Label("Editing this item only",x,121,width,21,13,Blue,true);
            }
            else Label(title,x,99,width,45,17,Ink,true);
        }

        void Inspector(float x)
        {
            bool editing=lab.Editing;
            float panelH=editing?356:213;
            Panel(x,91,286,panelH);
            if(editing) DesignPanel(x);
            else TrialPanel(x);
            float y=91+panelH+14;
            float height=h-y-17;
            Panel(x,y,286,height);
            Icon("ChartSpline",x+18,y+17,23,23,Blue);
            Label("Live data",x+50,y+8,134,41,18,Ink,true);
            Bind(Label("",x+175,y+9,94,40,16,Sub,true,TextAnchor.MiddleRight),()=>lab.bench.time.ToString("0.00")+" s");
            var tracked=lab.Tracked;
            if (tracked==null) { Label("Add or unpin a moving body to collect readings.",x+18,y+65,248,85,16,Sub); return; }
            Bind(Label("",x+18,y+47,252,25,14,Sub),()=>tracked.Title+"    /    "+(tracked.mass+tracked.payload).ToString("0.00")+" kg");
            string[] names={"Speed","Distance","Kinetic energy"};
            for(int i=0;i<3;i++)
            {
                int j=i;
                Label(names[i],x+18,y+77+31*i,137,29,15,Sub);
                Bind(Label("",x+135,y+77+31*i,133,29,17,Ink,true,TextAnchor.MiddleRight),()=>{
                    var sample=lab.bench.Read(tracked);
                    return j==0 ? sample.speed.ToString("0.00")+" m/s" :
                        j==1?sample.distance.ToString("0.00")+" m":sample.energy.ToString("0.00")+" J";
                });
            }
            if (height>=245)
            {
                Label("Speed (m/s)",x+18,y+174,145,23,13,Blue,true);
                Label("Time (s)",x+173,y+174,94,23,13,Sub,false,TextAnchor.MiddleRight);
                Bind(Label("",x+15,y+198,44,15,11,Sub),()=>Mathf.Max(.1f,lab.bench.Peak(tracked)*1.08f).ToString("0.00"));
                Label("0",x+17,y+height-37,29,18,11,Sub);
                Bind(Label("",x+185,y+height-24,81,17,11,Sub,false,TextAnchor.MiddleRight),()=>Mathf.Max(1,lab.bench.time).ToString("0.00"));
                var graph=Node("Speed over time",x+53,y+205,214,height-232).gameObject.AddComponent<SpeedPlot>();
                graph.raycastTarget=false;
                graph.Bind(lab.bench,tracked);
            }
        }
        void EnvironmentSliders(float x,float y)
        {
            var s=lab.experiment;
            Slider(x,y,"Gravity"," m/s²",0,20,.01f,()=>s.gravity,v=>s.gravity=v);
            Slider(x,y+64,"Table friction","",0,1,.01f,()=>s.friction,v=>s.friction=v);
            Slider(x,y+128,"Restitution","",0,1,.01f,()=>s.bounce,v=>s.bounce=v);
        }

        void DesignTransfers(float x,float y,float width)
        {
            float half=(width-10)/2;
            Button(x,y,half,53,"Export design","FileDown",()=>{Open("");lab.ExportDesign();},Pale,Blue,16);
            Button(x+half+10,y,half,53,"Import design","FolderOpen",()=>{Open("");lab.ImportDesign();},Pale,Blue,16);
        }

        void Dialog()
        {
            Button(-w,-h,w*3,h*3,"","",()=>Open(""),new Color(.04f,.10f,.17f,.44f),White);
            if(modal=="Import design" || modal=="Export design") { TransferDialog(); return; }
            if(modal=="Diagram") { DiagramDialog(); return; }
            if (lab.circuits && modal!="Camera") { CircuitDialog(); return; }
            if (LargeDialog()) return;
            float x=(w-524)/2,y=(h-462)/2;
            Panel(x,y,524,462);
            Label(modal,x+26,y+14,410,48,23,Ink,true);
            Button(x+457,y+16,44,40,"","X",()=>Open(""),Bg,Sub);
            if (modal=="My setup")
            {
                Label("Each save replaces the previous mechanics setup on this device. Export a design to keep a separate copy.",x+26,y+63,472,70,16,Sub);
                Button(x+26,y+145,472,53,"Save current setup","Save",()=>{lab.Save();Open("");},Blue,White,17);
                Button(x+26,y+208,472,53,"Open saved setup","FolderOpen",()=>{lab.Restore();Open("");},Bg,Ink,17);
                DesignTransfers(x+26,y+271,472);
                Area(x+26,y+349,472,1,Line);
                Button(x+26,y+372,472,55,"Start a blank table","Plus",()=>{lab.Load(Experiment.Preset(4));Open("");},Bg,Ink,17);
            }
            else if(modal=="Environment")
            {
                if(lab.Editing)
                {
                    var e=lab.experiment;
                    EnvironmentSliders(x+137,y+66);
                    Slider(x+137,y+255,"Gravity X"," m/s²",-15,15,.05f,()=>e.gravityX,v=>e.gravityX=v);
                    Slider(x+137,y+312,"Gravity Z"," m/s²",-15,15,.05f,()=>e.gravityZ,v=>e.gravityZ=v);
                    Button(x+27,y+388,220,45,"Earth defaults","RotateCcw",()=>{
                        lab.Checkpoint(); e.gravity=9.81f; e.gravityX=e.gravityZ=0; e.friction=.18f; e.bounce=.35f; e.rails=true;
                        lab.bench.Arrange(); lab.dirty=true;
                    },Pale,Blue);
                    Button(x+259,y+388,237,45,e.rails?"Edges closed":"Edges open","Box",()=>{
                        lab.Checkpoint(); e.rails=!e.rails;lab.bench.Arrange();lab.dirty=true;
                    },e.rails?Pale:Bg,Blue);
                }
                else Label("Reset your trial to edit the environment.",x+28,y+88,460,80,18,Sub);
            }
            else if(modal=="Notebook")
            {
                Label("Object       Total mass      Time      Distance      Peak speed",x+25,y+69,476,35,15,Sub,true);
                if(lab.log.Count==0) Label("Run an experiment and record a reading to compare trials in this session.",x+26,y+122,456,120,18,Sub);
                for(int i=0;i<6 && i+page*6<lab.log.Count;i++)
                    Label(lab.log[i+page*6],x+25,y+104+i*45,480,44,16,Ink);
                if(page>0) Button(x+24,y+390,96,47,"Newer","",()=>{page--;lab.dirty=true;},Bg,Ink);
                if((page+1)*6<lab.log.Count) Button(x+130,y+390,96,47,"Older","",()=>{page++;lab.dirty=true;},Bg,Ink);
                if (!lab.Editing) Button(x+245,y+390,254,47,"Export current trial CSV","FileDown",()=>{lab.Export();Open("");},Blue,White);
            }
            else
            {
                string[] hints={
                    "Choose All 27 tools to add equipment. Drag to move. Alt+drag lifts a piece. Use Pose to place it in 3D.",
                    "Shift+click selects multiple items. Use Multi-select on touchscreens. Drag a selected item to move the group.",
                    "Drop a mass on a cart. Set force in Motion. Select a body and choose Diagram to inspect its forces.",
                    "Run, pause or step. Record readings in Notebook and export a CSV before resetting.",
                    "Use the save menu to import or export a design. Choose Circuits to build a DC circuit."
                };
                for(int i=0;i<hints.Length;i++){
                    Label((i+1).ToString(),x+25,y+78+i*73,35,54,19,Blue,true);
                    Label(hints[i],x+57,y+78+i*73,435,58,16,Ink);
                }
            }
        }
    }
}
