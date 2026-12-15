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
        bool fold, clearView;
        // HUD panels are recreated after a selection or edit. Remember the
        // independent offset of each list in logical canvas units.
        enum ListView { Equipment, Circuit, Tracking, Experiments }
        readonly float[] offsets=new float[4];
        int lastTracked;
        public void TogglePanels() { clearView=!clearView;lab.dirty=true; }
        public bool Modal => modal.Length > 0;
        public float Left => (clearView ? 16 : lab.circuits || lab.Editing ? 202 : 130) * scale + safe.x;
        public float Right => (clearView ? 16 : fold ? 65 : 316) * scale + (Screen.width - safe.xMax);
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
            CreateCorners();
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
        // Keep the header and footer outside the mask. Buttons handle clicks
        // while their parent ScrollRect receives wheel, touch and drag input.
        // Unity cancels the child click once a drag crosses its threshold.
        void ScrollList(ListView list,float x,float y,float width,float height,float extent,Action<float> draw)
        {
            int slot=(int)list;
            float overflow=Mathf.Max(0,extent-height);
            float inner=width-(overflow>0?13:0);
            var host=Area(x,y,width,height,Color.clear,0,true).rectTransform;
            host.name=list+" list";
            var viewport=Node("Viewport",0,0,inner,height,host);
            viewport.gameObject.AddComponent<RectMask2D>();
            var content=Node("Content",0,0,inner,Mathf.Max(height,extent),viewport);
            var previous=layer;
            layer=content;
            try { draw(inner); }
            finally { layer=previous; }
            float offset=offsets[slot]=Mathf.Clamp(offsets[slot],0,overflow);
            if(overflow<=0) return;

            var scroll=host.gameObject.AddComponent<ScrollRect>();
            scroll.viewport=viewport;
            scroll.content=content;
            scroll.horizontal=false;
            scroll.vertical=true;
            scroll.movementType=ScrollRect.MovementType.Clamped;
            scroll.scrollSensitivity=48;
            scroll.decelerationRate=.10f;
            var rail=Area(inner,0,13,height,Color.clear,0,true,host);
            Area(5,0,4,height,Bg,2,false,rail.transform);
            var handle=Node("Handle",0,0,0,0,rail.transform);
            var thumb=Area(4,0,6,0,C(0x9aafca),3,false,handle);
            thumb.rectTransform.anchorMin=Vector2.zero;
            thumb.rectTransform.anchorMax=Vector2.up;
            var bar=rail.gameObject.AddComponent<Scrollbar>();
            bar.direction=Scrollbar.Direction.BottomToTop;
            bar.navigation=new Navigation{mode=Navigation.Mode.None};
            bar.targetGraphic=thumb;
            bar.handleRect=handle;
            bar.size=height/extent;
            bar.value=1-offset/overflow;
            scroll.verticalScrollbar=bar;
            content.anchoredPosition=new Vector2(0,offset);
            scroll.onValueChanged.AddListener(_=>offsets[slot]=Mathf.Clamp(content.anchoredPosition.y,0,overflow));
        }

        void ShelfActions(string picker)
        {
            float y=h-124;
            Button(16,y,51,44,"","Undo2",()=>lab.Undo(),White,lab.CanUndo?Ink:Sub).interactable=lab.CanUndo;
            Button(75,y,51,44,"","Redo2",()=>lab.Undo(true),White,lab.CanRedo?Ink:Sub).interactable=lab.CanRedo;
            Button(134,y,58,44,"","Layers3",()=>Open(picker),White,Ink);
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

        void Slider(float x,float y,string name,string unit,float min,float max,float step,Func<float> get,
                    Action<float> change,bool checkpoint=true,Func<float,string> format=null)
        {
            Label(name,x,y,155,23,15,Ink,true);
            var value=Label("",x+130,y,120,23,15,Blue,true,TextAnchor.MiddleRight);
            Bind(value,()=>format!=null ? format(get()) : get().ToString(step>=1?"0":step<.01f?"0.000":"0.00")+unit);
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
                if (!started) { if(checkpoint) lab.Checkpoint(); started=true; }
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
                if(modal=="Magnetism") Magnetism();
                else
                {
                    if (placing) Placement();
                    else if (lab.circuits) CircuitMain();
                    else Main();
                    if(Modal) Dialog();
                }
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
            PositionCorners();
        }

        void Open(string dialog)
        {
            if (!lab.circuits && dialog!="" && lab.mode==Classroom.Mode.Running) lab.Toggle();
            offsets[(int)ListView.Experiments]=0;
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
            bool magnetic=modal=="Magnetism";
            Area(0,0,w,73,White,0,true);
            Icon("brand",16,15,42,42,White);
            Label("Fieldlab",66,8,86,34,20,Ink,true);
            Label(magnetic?"MAGNETISM":lab.circuits?"CIRCUITS":"MECHANICS",67,39,86,22,12,Teal,true);
            void SwitchTo(bool circuits)
            {
                if(circuits==lab.circuits) { Open(""); return; }
                modal=""; page=0; fold=false; clearView=false;
                lab.SwapLab();
            }
            bool mechanics=magnetic || lab.circuits;
            Button(156,14,91,45,mechanics?"Mechanics":"Circuits","",()=>SwitchTo(!mechanics),Teal,White,14);
            if(magnetic) Button(253,14,96,45,"Circuits","",()=>SwitchTo(true),Teal,White,14);
            else Button(253,14,96,45,"Magnetism","",()=>Open("Magnetism"),Teal,White,14);
        }

        void Main()
        {
            bool editing=lab.Editing;
            bool running=lab.mode==Classroom.Mode.Running;
            ForceOverlay();
            WorkspaceHeader();
            string title=Experiment.Names[lab.experiment.lesson];
            Button(356,15,140,43,title,"BookOpen",()=>Open("Experiments"),Bg,Ink,title.Length>14?12:14);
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

            if (clearView) { ViewControls(editing); return; }
            if (editing) Toolbox();
            else TrackingShelf();
            ViewControls(editing);
            if (!editing) Button(132,91,147,43,"All pieces","Layers3",()=>Open("Pieces"),White,Ink);
            if (fold) Button(w-65,91,49,49,"","SlidersHorizontal",()=>{fold=false; lab.dirty=true;},White,Ink);
            else Inspector(w-302);
        }

        void TrackingShelf()
        {
            var bodies=lab.experiment.parts.FindAll(p=>p.Moving && !p.locked && p.mount==0);
            var tracked=lab.Tracked;
            float height=h-223;
            Panel(16,91,106,h-171);
            Label("TRACK",16,98,106,29,13,Sub,true,TextAnchor.MiddleCenter);
            if(tracked!=null && tracked.id!=lastTracked)
            {
                lastTracked=tracked.id;
                int slot=(int)ListView.Tracking;
                float top=Mathf.Max(0,bodies.IndexOf(tracked))*81;
                offsets[slot]=Mathf.Clamp(offsets[slot],top+81-height,top);
            }
            ScrollList(ListView.Tracking,21,134,96,height,bodies.Count*81,width=>{
                for(int i=0;i<bodies.Count;i++)
                {
                    var p=bodies[i];
                    float y=i*81;
                    Button(0,y,width,78,"","",()=>lab.Choose(p),p==tracked?Pale:White,Ink);
                    Icon(p.kind.ToString(),(width-64)/2,y+3,64,44,White);
                    Label(p.Title,0,y+46,width,31,13,Ink,true,TextAnchor.MiddleCenter);
                }
            });
        }

        // Both benches use the same orbit views, placement controls and alignment aids.
        void ViewControls(bool editable)
        {
            float cursor=16;
            void Tool(string icon,Action click,bool active=false)
            {
                Button(cursor,h-65,44,44,"",icon,click,active?Blue:White,active?White:Ink);
                cursor+=48;
            }
            Tool(clearView?"PanelRight":"Expand",TogglePanels,clearView);
            cursor+=8;
            if(!isAR)
            {
                Tool("MousePointer2",()=>lab.SetNavigation(0),lab.NavigationTool==0);
                Tool("Move",()=>lab.SetNavigation(1),lab.NavigationTool==1);
                Tool("Orbit",()=>lab.SetNavigation(2),lab.NavigationTool==2);
                cursor+=8;
                Tool("Minus",()=>lab.Zoom(.84f));
                Tool("Focus",lab.Home);
                Tool("Plus",()=>lab.Zoom(1.19f));
                Button(cursor,h-65,72,44,"View","",()=>Open("Camera"),White,Ink,14);
                cursor+=80;
            }
            if(editable)
            {
                if(Application.isMobilePlatform)
                {
                    Button(cursor,h-65,78,44,"AR","ScanLine",lab.ar.StartPlacement,isAR?Blue:White,isAR?White:Ink,14);
                    cursor+=82;
                    if(isAR) Button(cursor,h-65,146,44,"Virtual canvas","Box",lab.ar.DesktopMode,White,Ink,14);
                    if(isAR) cursor+=154;
                }
                if(isAR)
                {
                    Tool("Guides",lab.ToggleGuides,lab.guides);
                    Tool("Grid3X3",()=>{lab.grid=!lab.grid;lab.dirty=true;},lab.grid);
                }
                MultiToggle(cursor,h-65,137,44);
                cursor+=145;
                if(ShowingGroup) SelectionBar();
            }
            Button(cursor,h-65,124,44,"Diagram",lab.circuits?"Component":"Axis3D",()=>Open("Diagram"),Ink,White,14);
            if(!lab.circuits)
                Button(cursor+132,h-65,110,44,"Forces","ArrowUpRight",()=>{
                    showApplied=!showApplied;lab.dirty=true;
                },showApplied?ForceBg:White,showApplied?ForceInk:Sub,14);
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
            Label(count+" selected",x+15,93,124,41,16,Blue,true);
            Button(x+144,94,54,41,"","RotateCw",lab.Turn,Pale,Blue).interactable=count>0;
            Button(x+205,94,54,41,"","Copy",lab.Duplicate,Pale,Blue).interactable=count>0;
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
                Label("Primary item",x,121,width,21,13,Blue,true);
            }
            else Label(title,x,99,width,45,17,Ink,true);
        }

        void Inspector(float x)
        {
            bool editing=lab.Editing;
            float panelH=editing?356:213;
            Panel(x,91,286,panelH);
            if(editing) { DesignPanel(x); return; }
            TrialPanel(x);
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
            LivePlot(tracked,x,y,height);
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
            if(modal=="Graph") { GraphDialog(); return; }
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
                        lab.Checkpoint(); e.gravity=9.81f; e.gravityX=e.gravityZ=0; e.friction=.18f; e.bounce=.35f; e.rails=false;
                        lab.bench.Arrange(); lab.dirty=true;
                    },Pale,Blue);
                    Button(x+259,y+388,237,45,e.rails?"Use infinite canvas":"Use table with rails","Box",
                        ()=>lab.SetRails(!e.rails),e.rails?Pale:Bg,Blue);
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
                    "Pan on empty space. Right-drag to orbit. Pinch or scroll to zoom. F frames a selection. Home fits all.",
                    "Shift+click selects multiple items. Use Multi-select on touchscreens. Drag a selected item to move the group.",
                    "Set force in Motion. Toggle Forces to see the applied arrows. Tap the live graph to set its axes.",
                    "Move pieces by dragging. Alt+drag lifts a piece. Use Pose to set exact rotations and move along each axis.",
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
