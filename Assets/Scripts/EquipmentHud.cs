using System;
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.UI;

namespace Fieldlab
{
    public sealed partial class LabHud
    {
        static readonly Kind[] Quick = { Kind.Cart,Kind.Block,Kind.Mass,Kind.Ball,Kind.Ramp,Kind.Mat,Kind.Domino,Kind.Wheel,Kind.Spring,Kind.Gate };
        // Legacy shapes remain loadable in saved experiments. Mat materials share a single entry.
        static readonly Kind[] Library = {
            Kind.Cart, Kind.Block, Kind.Mass, Kind.Ball, Kind.Puck, Kind.Wheel, Kind.Hoop,
            Kind.Domino, Kind.Cylinder, Kind.Plank, Kind.Beam, Kind.Cone, Kind.Ramp, Kind.Platform,
            Kind.Steps, Kind.Mat, Kind.Conveyor, Kind.Trampoline, Kind.Bumper, Kind.Post, Kind.Wall,
            Kind.Anchor, Kind.Spring, Kind.Rope, Kind.Rod, Kind.Hinge, Kind.Gate
        };
        int tab, subset;
        Part active;
        int firstId;
        Kind connector;
        void Switching(int t, int group=0) { tab=t; subset=group; lab.dirty=true; }
        static bool IsLink(Kind k) => k==Kind.Spring || k==Kind.Rope || k==Kind.Rod || k==Kind.Hinge;
        void AddPiece(Kind k)
        {
            if (IsLink(k))
            {
                connector=k; firstId=0;
                Open("Connect " + Part.Name(k));
            }
            else { lab.Add(k); fold=false; Open(""); }
        }

        void Toolbox()
        {
            Panel(16,91,176,455);
            Button(25,100,158,45,"All 27 tools","LayoutGrid",()=>Open("Equipment"),Blue,White,16);
            for (int i=0;i<Quick.Length;i++)
            {
                var k=Quick[i];
                float x=23+i%2*82, y=151+i/2*78;
                Button(x,y,80,75,"","",()=>AddPiece(k),White,Ink);
                Icon(k.ToString(),x+9,y+3,62,44,White);
                Label(Part.Name(k),x,y+46,80,26,13,Ink,true,TextAnchor.MiddleCenter);
            }
            Button(16,556,51,44,"","Undo2",()=>lab.Undo(),White,lab.CanUndo?Ink:Sub);
            Button(75,556,51,44,"","Redo2",()=>lab.Undo(true),White,lab.CanRedo?Ink:Sub);
            Button(134,556,58,44,"","Layers3",()=>Open("Pieces"),White,Ink);
        }

        void PickGrid(float x,float y)
        {
            bool connecting=modal.StartsWith("Connect ");
            var list = lab.experiment.parts.FindAll(p=>!connecting || (!p.Link && p.kind!=Kind.Gate && p.mount==0));
            string hint=lab.Editing ? "Shift+click selects multiple items. Use Multi-select on touchscreens." :
                "Choose a piece to inspect it, even if another piece is in front.";
            if (connecting)
            {
                if (list.Count<2) hint="Add two pieces first, including a movable object.";
                else if (firstId==0) hint=connector==Kind.Hinge ? "Choose the rotating body. Its center becomes the pivot." : "Choose the first endpoint.";
                else hint="From "+lab.experiment.Find(firstId).Title+"   ·   Pick the second endpoint.";
                if (firstId!=0) Button(x+689,y+61,169,34,"Start over","RotateCcw",()=>{firstId=0; page=0; lab.dirty=true;},Pale,Blue);
            }
            if(!connecting && lab.Editing)
            {
                Label(lab.GroupCount+" selected",x+449,y+11,191,43,16,Blue,true,TextAnchor.MiddleRight);
                MultiToggle(x+654,y+11,158,43);
                if(lab.Additive) hint="Tap items to add or remove them. Close this list when finished.";
            }
            Label(hint,x+27,y+56,655,42,16,Sub);
            const int perPage=24;
            for(int i=0;i<perPage && i+page*perPage<list.Count;i++)
            {
                Part q=list[i+page*perPage];
                float a=x+24+143*(i%6), b=y+109+95*(i/6);
                bool chosen=connecting?firstId==q.id:lab.IsGrouped(q.id) || q==lab.selected;
                var button=Button(a,b,133,85,"","",()=>{
                    if (!connecting)
                    {
                        bool keepOpen=lab.Editing && AddToSelection;
                        lab.Choose(q); fold=false;
                        if (!keepOpen) { lab.Focus(); Open(""); }
                        else lab.dirty=true;
                        return;
                    }
                    if (firstId==0) { firstId=q.id; lab.dirty=true; }
                    else if (lab.Connect(connector,firstId,q.id)) { fold=false; Open(""); }
                },chosen?Pale:Bg,Ink);
                if (connecting && (firstId==q.id || (connector==Kind.Hinge && firstId==0 && (!q.Moving || q.locked)))) button.interactable=false;
                Icon(q.kind.ToString(),a+30,b+3,73,51,White);
                if(chosen && !connecting) Icon("Check",a+104,b+7,21,21,Blue);
                Label(q.Title,a,b+51,133,29,14,chosen?Blue:Ink,true,TextAnchor.MiddleCenter);
            }
            if (page>0) Button(x+27,y+501,147,42,"Previous","ChevronLeft",()=>{page--;lab.dirty=true;},Bg,Ink);
            if ((page+1)*perPage<list.Count) Button(x+714,y+501,147,42,"Next","ChevronRight",()=>{page++;lab.dirty=true;},Bg,Ink);
            Label(list.Count==0?"No pieces yet":list.Count+" pieces",x+303,y+503,275,35,15,Sub,false,TextAnchor.MiddleCenter);
        }

        bool LargeDialog()
        {
            if (modal=="Camera")
            {
                float u=w/2-284,v=h/2-193;
                Panel(u,v,568,386);
                Label("Camera view",u+24,v+12,334,47,22,Ink,true);
                Button(u+505,v+12,44,42,"","X",()=>Open(""),Bg,Sub);
                string[] modes={"Orbit","Top","Front","Side"};
                for (int i=0;i<4;i++)
                {
                    int k=i;
                    Button(u+22+132*i,v+75,124,61,modes[i],"",()=>{lab.ViewFrom(k);Open("");},Pale,Blue,17);
                }
                Button(u+22,v+150,256,50,"Fit all  ·  0","Focus",()=>{lab.Home();Open("");},Bg,Ink,16);
                Button(u+286,v+150,256,50,"Focus selection  ·  F","Crosshair",()=>{lab.Focus();Open("");},Bg,Ink,16).interactable=lab.GroupCount>0;
                Button(u+22,v+212,256,50,lab.guides?"Guides on":"Guides off","Guides",lab.ToggleGuides,lab.guides?Pale:Bg,lab.guides?Blue:Sub,16);
                Button(u+286,v+212,256,50,lab.grid?"Snap to 1 cm":"Grid off","Grid3X3",()=>{
                    lab.grid=!lab.grid;lab.dirty=true;
                },lab.grid?Pale:Bg,lab.grid?Blue:Sub,16);
                Label("Select (V) to edit. Pan (H) or orbit (O) anywhere. Pinch or scroll to zoom. Drag empty space to pan or right-drag to orbit.",u+24,v+270,520,69,15,Sub);
                Bind(Label("",u+24,v+336,520,32,14,Teal,true),()=>lab.CanvasReading);
                return true;
            }
            if(modal!="Equipment" && modal!="Experiments" && modal!="Pieces" && !modal.StartsWith("Connect "))return false;
            float x=w/2-448, y=h/2-282;
            Panel(x,y,896,564);
            Label(modal,x+26,y+8,491,52,23,Ink,true);
            Button(x+833,y+13,42,39,"","X",()=>Open(""),Bg,Sub);
            if(modal=="Equipment")
            {
                Label("Select to add   /   27 tools",x+491,y+12,311,43,15,Sub,true,TextAnchor.MiddleRight);
                for(int i=0;i<Library.Length;i++)
                {
                    Kind k=Library[i];
                    float a=x+22+122*(i%7), b=y+71+113*(i/7);
                    Button(a,b,117,104,"","",()=>AddPiece(k),IsLink(k)?Pale:Bg,Ink);
                    Icon(k.ToString(),a+16,b+9,84,59,White);
                    Label(Part.Name(k),a,b+65,117,32,14,IsLink(k)?Blue:Ink,true,TextAnchor.MiddleCenter);
                }
                Label("Blue tiles connect two pieces. Place the pieces before choosing a connector.",x+23,y+522,850,28,14,Sub,false,TextAnchor.MiddleCenter);
            }
            else if (modal=="Experiments")
            {
                for (int i=0;i<Experiment.Names.Length;i++)
                {
                    int n=i;
                    float a=x+21+430*(i%2), b=y+63+70*(i/2);
                    Button(a,b,422,64,"","",()=>{lab.Load(Experiment.Preset(n)); fold=false; Open("");}, n==lab.experiment.lesson?Pale:Bg,Ink);
                    Label(Experiment.Names[n],a+14,b+1,391,25,16,Ink,true);
                    Label(Experiment.Questions[n],a+14,b+22,391,38,13,Sub);
                }
            }
            else PickGrid(x,y);
            return true;
        }

        void Tabs(float x, float y, string[] labels, int current, Action<int> select)
        {
            float step=258f/labels.Length;
            for(int i=0;i<labels.Length;i++)
            {
                int n=i;
                Button(x+i*step,y,step-3,36,labels[i],"",()=>select(n),current==n?Pale:Bg,current==n?Blue:Sub,13);
            }
        }

        void DesignPanel(float x)
        {
            Part p=lab.selected;
            if (active!=p) { tab=subset=0; active=p; }
            Button(x+235,103,39,39,"","ChevronRight",()=>{fold=true;lab.dirty=true;},Bg,Sub);
            if (p==null)
            {
                Label("Environment",x+17,101,204,43,20,Ink,true);
                EnvironmentSliders(x+18,164);
                Button(x+18,374,250,50,"More settings","Settings2",()=>Open("Environment"),Pale,Blue);
                return;
            }
            Button(x+8,97,218,52,"","",()=>Open("Pieces"),White,Ink);
            Icon(p.kind.ToString(),x+12,103,54,38,White);
            SelectedTitle(p.Title,x+71,154);
            if (p.Link)
            {
                LinkPanel(p,x);
                return;
            }
            if (p.mount!=0)
            {
                Slider(x+18,166,"Mass"," kg",.05f,10,.05f,()=>p.mass,v=>{p.mass=v;lab.Changed(p);});
                Label("Loaded on "+lab.experiment.Find(p.mount).Title+". Move the mass away to detach it.",x+19,241,245,100,16,Sub);
            }
            else
            {
                string[] tabs=p.Moving?new[]{"Setup","Pose","Motion","Body"}:new[]{"Setup","Pose","Surface"};
                if (tab>=tabs.Length) tab=subset=0;
                Tabs(x+15,148,tabs,tab,n=>Switching(n));
                switch(tab)
                {
                    case 0: QuickFields(p,x+18,195); break;
                    case 1: PoseFields(p,x+18,192); break;
                    case 2: if(p.Moving) MotionFields(p,x+18,192); else SurfaceFields(p,x+18,196); break;
                    case 3: BodyFields(p,x+18,192); break;
                }
            }
            bool group=lab.GroupCount>1;
            if(p.mount==0) Button(x+12,396,group?83:100,40,"Rotate",group?"":"RotateCw",lab.Turn,Bg,Ink,14);
            Button(x+(group?101:118),396,group?69:93,40,"Copy",group?"":"Copy",lab.Duplicate,Bg,Ink,14);
            if(group) Button(x+176,396,97,40,"Delete "+lab.GroupCount,"",lab.Remove,Blush,Danger,14);
            else Button(x+217,396,56,40,"","Trash2",lab.Remove,Bg,Danger);
        }

        void LinkPanel(Part p, float x)
        {
            var one=lab.experiment.Find(p.a);
            var two=lab.experiment.Find(p.b);
            Label(one.Title+"   /   "+two.Title,x+18,147,255,34,14,Sub,true);
            if (p.kind!=Kind.Hinge)
                Slider(x+18,194,p.kind==Kind.Rope?"Max length":"Rest length"," m",.01f,
                    Mathf.Min(30000,Mathf.Max(2.5f,p.length*1.5f)),.01f,()=>p.length,v=>{p.length=v;lab.Changed(p);});
            if (p.kind==Kind.Spring)
            {
                Slider(x+18,251,"Stiffness"," N/m",1,120,1,()=>p.stiffness,v=>p.stiffness=v);
                Slider(x+18,308,"Damping"," Ns/m",0,6,.05f,()=>p.damping,v=>p.damping=v);
            }
            else Label(p.kind==Kind.Hinge?"The first body pivots about its local Z axis relative to the second body.":p.kind==Kind.Rod?"The rod holds the centers at a fixed distance.":"The rope allows slack until it reaches its full length.",x+18,251,248,112,16,Sub);
            bool group=lab.GroupCount>1;
            if(p.kind!=Kind.Hinge) Button(x+14,389,group?149:188,44,"Match distance",group?"":"Ruler",()=>{
                lab.Checkpoint();p.length=Mathf.Max(.01f,Vector3.Distance(one.Center,two.Center));lab.Changed(p);lab.dirty=true;
            },Pale,Blue);
            if(group) Button(x+170,389,101,44,"Delete "+lab.GroupCount,"",lab.Remove,Blush,Danger,14);
            else Button(x+209,389,62,44,"","Trash2",lab.Remove,Bg,Danger);
        }

        void QuickFields(Part p,float x,float y)
        {
            if (p.Moving)
            {
                Slider(x,y,"Mass"," kg",.05f,10,.01f,()=>p.mass,v=>{p.mass=v;lab.Changed(p);});
                Slider(x,y+60,"Initial speed X"," m/s",-4,4,.05f,()=>p.speed,v=>{p.speed=v;lab.Changed(p,false);});
                Slider(x,y+120,"Force X"," N",-10,10,.05f,()=>p.force,v=>p.force=v);
                return;
            }
            if (p.Stretch)
                Slider(x,y,"Length"," m",.15f,1.50f,.01f,()=>p.length,v=>{p.length=v;lab.Changed(p);});
            else
                Slider(x,y,"Height above"," m",Mathf.Max(0,p.lift-1.5f),Mathf.Min(Experiment.MaxLift,p.lift+1.5f),.005f,()=>p.lift,v=>{p.lift=v;lab.Changed(p,false);});
            Slider(x,y+60,"Scale","x",.25f,3f,.01f,()=>p.scale,v=>{p.scale=v;lab.Changed(p,false);});
            if (p.kind==Kind.Ramp) Slider(x,y+120,"Incline","°",4,50,1,()=>p.angle,v=>{p.angle=v;lab.Changed(p);});
            else if (p.kind==Kind.Conveyor) Slider(x,y+120,"Belt speed"," m/s",-2,2,.05f,()=>p.speed,v=>p.speed=v);
            else if(p.kind==Kind.Gate) Label("The gate measures crossing speed and time without stopping a body.",x,y+115,251,71,14,Sub);
            else Slider(x,y+120,"Friction","",0,1,.005f,()=>p.mu,v=>{p.mu=v;lab.Changed(p);});
        }

        void PoseFields(Part p,float x,float y)
        {
            Tabs(x-3,y,new[]{"Move","Rotate","Options"},subset,n=>Switching(1,n));
            y+=41;
            if (subset==0)
            {
                Slider(x,y,"X"," m",p.x-.8f,p.x+.8f,.005f,()=>p.x,v=>lab.Place(p,v,p.z));
                Slider(x,y+52,p.free?"Y":"Lift Y"," m",Mathf.Max(0,p.lift-1.5f),Mathf.Min(Experiment.MaxLift,p.lift+1.5f),.005f,()=>p.lift,v=>{p.lift=v;lab.Changed(p,false);});
                Slider(x,y+104,"Z"," m",p.z-.8f,p.z+.8f,.005f,()=>p.z,v=>lab.Place(p,p.x,v));
            }
            else if (subset==1)
            {
                Slider(x,y,"Roll X","°",-180,180,1,()=>p.roll,v=>{p.roll=v;lab.Changed(p,false);});
                Slider(x,y+52,"Yaw Y","°",0,360,1,()=>p.yaw,v=>{p.yaw=(int)v%360;lab.Changed(p,false);});
                Slider(x,y+104,"Tilt Z","°",-180,180,1,()=>p.tilt,v=>{p.tilt=v;lab.Changed(p,false);});
            }
            else
            {
                Slider(x,y,"Scale","x",.25f,3f,.01f,()=>p.scale,v=>{p.scale=v;lab.Changed(p,false);});
                Button(x,y+60,122,41,p.free?"Free":"Snap","",()=>{
                    lab.Checkpoint();p.free=!p.free;p.lift=p.free?Mathf.Clamp(p.y,0,Experiment.MaxLift):0;lab.Changed(p,false);lab.dirty=true;
                },p.free?Pale:Bg,Ink);
                Button(x+128,y+60,122,41,lab.grid?"Grid on":"Grid off","",()=>{lab.grid=!lab.grid;lab.dirty=true;},lab.grid?Pale:Bg,Ink);
                Label("Free ignores supports. Grid rounds horizontal movement to 1 cm.",x,y+105,252,48,13,Sub);
            }
        }

        void MotionFields(Part p,float x,float y)
        {
            Tabs(x-3,y,new[]{"Velocity","Force","Spin"},subset,n=>Switching(2,n));
            y+=41;
            void Put(Action apply) { apply(); lab.Changed(p,false); }
            if (subset==0)
            {
                Slider(x,y,"Forward X"," m/s",-4,4,.05f,()=>p.speed,v=>Put(()=>p.speed=v));
                Slider(x,y+52,"Vertical Y"," m/s",-4,4,.05f,()=>p.upSpeed,v=>Put(()=>p.upSpeed=v));
                Slider(x,y+104,"Side Z"," m/s",-4,4,.05f,()=>p.sideSpeed,v=>Put(()=>p.sideSpeed=v));
            }
            else if (subset==1)
            {
                Slider(x,y,"Forward X"," N",-10,10,.05f,()=>p.force,v=>p.force=v);
                Slider(x,y+52,"Vertical Y"," N",-10,10,.05f,()=>p.upForce,v=>p.upForce=v);
                Slider(x,y+104,"Side Z"," N",-10,10,.05f,()=>p.sideForce,v=>p.sideForce=v);
            }
            else
            {
                Slider(x,y,"Spin X","°/s",-1080,1080,5,()=>p.spinX,v=>p.spinX=v);
                Slider(x,y+52,"Spin Y","°/s",-1080,1080,5,()=>p.spinY,v=>p.spinY=v);
                Slider(x,y+104,"Spin Z","°/s",-1080,1080,5,()=>p.spinZ,v=>p.spinZ=v);
            }
        }

        void Restitution(Part p,float x,float y)
        {
            Slider(x,y,"Restitution","",0,1,.01f,()=>p.bounce<0?lab.experiment.bounce:p.bounce,v=>p.bounce=v);
        }

        void BodyFields(Part p,float x,float y)
        {
            Tabs(x-3,y,new[]{"Material","Locks"},subset,n=>Switching(3,n));
            y+=41;
            if (subset==0)
            {
                Restitution(p,x,y);
                Slider(x,y+52,"Gravity scale","x",0,2,.05f,()=>p.gravityScale,v=>p.gravityScale=v);
                Slider(x,y+104,"Air resistance"," /s",0,5,.05f,()=>p.drag,v=>p.drag=v);
            }
            else
            {
                for (int i=0;i<2;i++)
                {
                    Label(i==0?"Lock move":"Lock spin",x,y+i*48,101,40,14,Sub,true);
                    for(int j=0;j<3;j++)
                    {
                        int mask=1<<(i*3+j);
                        bool on=(p.locks & mask)!=0;
                        Button(x+106+49*j,y+48*i,44,39,"XYZ"[j].ToString(),"",()=>{
                            lab.Checkpoint();p.locks^=mask;lab.Changed(p,false);lab.dirty=true;
                        },on?Blue:Bg,on?White:Ink);
                    }
                }
                Button(x,y+100,122,41,p.locked?"Unpin":"Pin","",()=>{lab.Checkpoint();p.locked=!p.locked;lab.Changed(p,false);lab.dirty=true;},p.locked?Blue:Bg,p.locked?White:Ink);
                Button(x+128,y+100,122,41,"Defaults","",()=>{
                    lab.Checkpoint();p.locks=0;p.locked=false;p.bounce=-1;p.drag=0;p.gravityScale=1;lab.Changed(p,false);lab.dirty=true;
                },Bg,Ink);
            }
        }

        void SurfaceFields(Part p,float x,float y)
        {
            if(p.kind==Kind.Gate)
            {
                Label("A photogate detects crossings through the arch. Select it during a trial to read the last speed, time and crossing count.",x,y,246,161,16,Sub);
                return;
            }
            Slider(x,y,"Friction","",0,1,.005f,()=>p.mu,v=>{p.mu=v;lab.Changed(p);});
            Restitution(p,x,y+60);
            if (p.Coating)
            {
                void Preset(Kind kind, string name, int i)
                {
                    Button(x+i*85,y+125,80,39,name,"",()=>{
                        lab.Checkpoint();
                        p.kind=kind;
                        p.mu=kind==Kind.Mat?.36f:kind==Kind.Ice?.015f:.72f;
                        lab.Changed(p);
                        lab.dirty=true;
                    },p.kind==kind?Pale:Bg,p.kind==kind?Blue:Ink,14);
                }
                Preset(Kind.Ice,"Ice",0);
                Preset(Kind.Mat,"Mat",1);
                Preset(Kind.Sand,"Sand",2);
                return;
            }
            Label("Friction slows sliding. Higher restitution increases rebound.",x,y+119,248,55,14,Sub);
        }

        void TrialPanel(float x)
        {
            var p=lab.selected;
            if (p==null || (!p.Link && p.kind!=Kind.Gate)) p=lab.Tracked;
            Button(x+236,104,38,38,"","ChevronRight",()=>{fold=true;lab.dirty=true;},Bg,Sub);
            if(p==null) return;
            Icon(p.kind.ToString(),x+13,103,59,42,White);
            Label(p.Title,x+76,102,158,44,17,Ink,true);
            Area(x+16,154,254,1,Line);
            if(p.kind==Kind.Gate)
            {
                Bind(Label("",x+18,160,250,74,16,Ink),()=>p.gateCount==0?"Listening for a crossing...":
                    "Crossings   "+p.gateCount+"\nLast   "+p.gateTime.ToString("0.00")+" s     "+p.gateSpeed.ToString("0.00")+" m/s");
            }
            else if (p.Link)
                Bind(Label("",x+18,161,250,67,16,Ink),()=>"Center separation\n"+lab.bench.Separation(p).ToString("0.000")+" m");
            else
            {
                Label("Total mass",x+18,161,145,32,15,Sub);
                Label((p.mass+p.payload).ToString("0.00")+" kg",x+153,161,115,32,16,Ink,true,TextAnchor.MiddleRight);
                Bind(Label("",x+18,196,252,32,14,Sub),()=>"Spin    "+lab.bench.Read(p).angularVelocity.magnitude.ToString("0.00")+" rad/s");
            }
            Button(x+15,240,256,46,"Record tracked body","NotebookText",lab.Record,Pale,Blue);
        }
    }
}
