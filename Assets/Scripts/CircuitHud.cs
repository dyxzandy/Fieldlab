using System;
using System.Globalization;
using UnityEngine;
using UnityEngine.UI;

namespace Fieldlab
{
    // The same live circuit drives the tabletop meters, the inspector and the
    // measurement sheet. Only structural edits rebuild the retained controls.
    public sealed partial class LabHud
    {
        static readonly DeviceKind[] Instruments={
            DeviceKind.Battery,DeviceKind.Switch,DeviceKind.Resistor,DeviceKind.Rheostat,
            DeviceKind.Ammeter,DeviceKind.Voltmeter,DeviceKind.Lamp,
            DeviceKind.Capacitor,DeviceKind.Inductor,DeviceKind.Diode,DeviceKind.LED,
            DeviceKind.Fuse,DeviceKind.Thermistor,DeviceKind.LDR
        };
        static readonly Color RedPost=C(0xc93440), BlackPost=C(0x25354a), Mint=C(0xe4f6f2), Blush=C(0xffeaec);
        bool circuitSize;

        static string Quantity(double value,string unit)
        {
            if(double.IsInfinity(value) || double.IsNaN(value)) return "—";
            if(Math.Abs(value)<1e-10) value=0;
            if(value!=0 && Math.Abs(value)<1e-5) { value*=1e6; unit="µ"+unit; }
            else if(value!=0 && Math.Abs(value)<.01) { value*=1000; unit="m"+unit; }
            return value.ToString(unit=="A"?"0.000":"0.00#",CultureInfo.InvariantCulture)+" "+unit;
        }

        string Reading(Device d,int n)
        {
            if(lab.circuit.fault || d.floating && n!=1) return "—";
            return n==0?Quantity(d.voltage,"V"):n==1?Quantity(d.current,"A"):Quantity(d.power,"W");
        }

        string EndName(int key)
        {
            var d=lab.circuit.Find(key/2);
            return d==null?"":d.Title+((key&1)==0?"  +":"  −");
        }

        void SelectTerminal(int key)
        {
            // A wire begun from the inspector can be finished on the table.
            if(key>=0) lab.Additive=false;
            lab.Wire(key);
        }

        void CircuitMain()
        {
            WorkspaceHeader();
            var c=lab.circuit;
            int lesson=Mathf.Clamp(c.lesson,0,Circuit.Names.Length-1);
            Button(356,15,140,43,Circuit.Names[lesson],"BookOpen",()=>Open("Circuit experiments"),Bg,Ink,Circuit.Names[lesson].Length>14?12:14);

            // A pending lead remains visible and cancellable even with the
            // inspector folded or when the user is choosing a device from a list.
            bool pending=lab.terminal>=0;
            float space=w-867;
            var badge=Area(507,14,space,45,Mint,10);
            var state=Label("",516,15,space-(pending?57:18),43,15,Teal,true,TextAnchor.MiddleCenter);
            state.resizeTextForBestFit=true;
            state.resizeTextMinSize=11;
            state.resizeTextMaxSize=15;
            state.verticalOverflow=VerticalWrapMode.Truncate;
            bindings.Add(()=>{
                badge.color=pending?Pale:c.fault?Blush:Mint;
                state.color=pending?Blue:c.fault?Danger:Teal;
                state.text=pending?EndName(lab.terminal)+"   ·   Pick next terminal":c.status;
            });
            if(pending) Button(507+space-42,18,37,37,"","X",()=>lab.Wire(-1),White,Blue);
            Button(w-352,15,117,43,"Wires  "+c.wires.Count,"",()=>Open("Wires"),Pale,Blue);
            Button(w-227,15,104,43,"Export","FileDown",lab.ExportCircuit,Bg,Ink);
            Button(w-115,15,45,43,"","Save",()=>Open("My circuit"),Bg,Ink);
            Button(w-62,15,45,43,"","CircleHelp",()=>Open("Circuit guide"),Bg,Ink);

            if(clearView) { ViewControls(true); return; }
            Panel(16,91,176,h-225);
            Label("ADD COMPONENT",29,98,150,34,13,Sub,true,TextAnchor.MiddleCenter);
            const float row=61;
            ScrollList(ListView.Circuit,23,135,164,h-278,row*(Instruments.Length+1),width=>{
                for(int i=0;i<Instruments.Length;i++)
                {
                    DeviceKind kind=Instruments[i];
                    float y=i*row;
                    Button(0,y,width,56,"","",()=>{ fold=false; lab.AddDevice(kind); },Bg,Ink);
                    Icon(kind.ToString(),3,y+9,54,38,White);
                    Label(kind.ToString(),59,y,width-61,56,14,Ink,true);
                }
                float last=Instruments.Length*row;
                Button(0,last,width,56,"","",()=>Open("Wires"),Pale,Blue);
                Icon("Wire",3,last+9,54,38,White);
                Label("Wires",59,last,width-61,56,14,Blue,true);
            });
            ShelfActions("Readings");
            ViewControls(true);
            if(fold) Button(w-65,91,49,49,"","SlidersHorizontal",()=>{fold=false;lab.dirty=true;},White,Ink);
            else CircuitInspector(w-302);
        }

        void CircuitInspector(float x)
        {
            var d=lab.device;
            Panel(x,91,286,327);
            Button(x+234,103,39,39,"","ChevronRight",()=>{fold=true;lab.dirty=true;},Bg,Sub);
            if(d==null)
            {
                Label("Build a circuit",x+18,99,210,49,21,Ink,true);
                Icon("Wire",x+106,151,74,52,White);
                Label("Add a component, then drag it into place. Tap two terminals to connect them.",x+21,206,244,86,17,Sub,false,TextAnchor.MiddleCenter);
                Button(x+17,304,252,45,"Choose an experiment","BookOpen",()=>Open("Circuit experiments"),Blue,White);
                Button(x+17,358,252,43,"How to wire","CircleHelp",()=>Open("Circuit guide"),Bg,Ink);
            }
            else
            {
                Icon(d.kind.ToString(),x+9,102,57,40,White);
                SelectedTitle(d.Title,x+69,162);
                void Tab(bool size)
                {
                    bool active=circuitSize==size;
                    Button(x+(size?147:17),147,122,34,size?"Size":"Setup","",
                        ()=>{circuitSize=size;lab.dirty=true;},active?Pale:Bg,active?Blue:Sub,15);
                }
                Tab(false);
                Tab(true);
                if(circuitSize) DeviceSize(x+18,190,d);
                else
                {
                    DeviceSettings(x+18,186,d);
                    Slider(x+18,285,"Rotation","°",0,359,1,()=>d.yaw,v=>lab.RotateSelection((int)v-d.yaw,true));
                    for(int i=0;i<2;i++)
                    {
                        int key=2*d.id+i;
                        bool activePost=key==lab.terminal;
                        Button(x+17+130*i,341,122,33,activePost?"Cancel":i==0?"+   Red":"−   Black","",
                            ()=>SelectTerminal(activePost?-1:key),i==0?RedPost:BlackPost,White,16);
                    }
                    Button(x+17,378,76,33,"+90°","",lab.Turn,Bg,Ink);
                    Button(x+100,378,72,33,"Copy","",lab.Duplicate,Bg,Ink);
                    Button(x+179,378,90,33,lab.GroupCount>1?"Delete "+lab.GroupCount:"Delete","",lab.DeleteDevice,Blush,Danger,14);
                }
            }

            Panel(x,432,286,h-449);
            if(lab.circuit.lesson==5 || lab.circuit.lesson==6)
                Button(x+17,443,120,37,"Trace","ChartSpline",()=>Open("Circuit trace"),Pale,Blue,14)
                    .interactable=!lab.circuit.fault;
            else Label("Live DC",x+17,442,136,39,19,Ink,true);
            Button(x+144,443,125,37,"Readings","Gauge",()=>Open("Readings"),Pale,Blue,14);
            Area(x+16,490,254,1,Line);
            if(d==null)
            {
                Label(lab.circuit.parts.Count+" components     "+lab.circuit.wires.Count+" wires",x+18,501,250,42,16,Ink,true);
                Label("Select a component to see its voltage, current and power.",x+18,548,251,73,16,Sub);
                return;
            }

            string[] names={"Voltage","Current","Power"};
            for(int i=0;i<3;i++)
            {
                int n=i;
                Label(names[i],x+18,496+i*37,110,37,16,Sub);
                Bind(Label("",x+111,496+i*37,158,37,18,Ink,true,TextAnchor.MiddleRight),()=>Reading(d,n));
            }
            var note=Label("",x+18,609,250,46,13,Sub);
            Bind(note,()=>lab.circuit.fault?FaultHint(lab.circuit.status):
                d.floating?"The terminals have no shared voltage reference.":
                d.kind==DeviceKind.Capacitor?"Steady DC  ·  "+Quantity(d.Charge,"C")+"  ·  "+Quantity(d.Energy,"J"):
                d.kind==DeviceKind.Inductor?"Steady DC  ·  "+Quantity(d.Energy,"J")+" stored":
                d.kind==DeviceKind.Thermistor || d.kind==DeviceKind.LDR ?
                    "Resistance   "+Quantity(d.Resistance,"Ω"):
                d.kind==DeviceKind.Fuse ? d.tripped ? "Tripped. Reduce current or increase the rating to reset." :
                    "Intact. The fuse opens above its current rating.":
                d.kind==DeviceKind.Battery?"Positive current leaves the red terminal of a supplying battery.":
                "Positive current enters the red terminal.");
        }

        static string FaultHint(string status)
        {
            if(status=="Short circuit") return "Open Wires and remove the path bypassing the load.";
            if(status=="Ammeter bypassed") return "Remove the lead across the ammeter. Connect it in series.";
            if(status=="Ideal source loop") return "Break the loop of ideal sources or meters. Add resistance.";
            return "Check the wiring and component values before measuring.";
        }

        void DeviceSize(float x,float y,Device d)
        {
            float startX=d.x, startZ=d.z;
            void Resize(float sx,float sy,float sz) => lab.ResizeDevice(d,sx,sy,sz,startX,startZ);
            Slider(x,y,"Length X","%",50,250,1,()=>d.scaleX*100,v=>Resize(v/100,d.scaleY,d.scaleZ));
            Slider(x,y+59,"Width Z","%",50,250,1,()=>d.scaleZ*100,v=>Resize(d.scaleX,d.scaleY,v/100));
            Slider(x,y+118,"Height Y","%",50,250,1,()=>d.scaleY*100,v=>Resize(d.scaleX,v/100,d.scaleZ));
            Button(x,y+181,250,38,"Reset size","",()=>{
                lab.Checkpoint(); Resize(1,1,1); lab.dirty=true;
            },Bg,Ink,15).interactable=d.scaleX!=1 || d.scaleY!=1 || d.scaleZ!=1;
        }

        void DeviceSettings(float x,float y,Device d)
        {
            if(d.kind==DeviceKind.Switch)
            {
                Label(d.closed?"Closed   ·   connected":"Open   ·   disconnected",x,y,251,33,16,d.closed?Teal:Sub,true);
                Button(x,y+41,250,48,d.closed?"Open switch":"Close switch","",()=>{
                    lab.Checkpoint(); d.closed=!d.closed; lab.RefreshCircuit(); lab.dirty=true;
                },d.closed?Mint:Blue,d.closed?Teal:White,17);
            }
            else if(d.kind==DeviceKind.Ammeter || d.kind==DeviceKind.Voltmeter)
            {
                bool amps=d.kind==DeviceKind.Ammeter;
                Bind(Label("",x,y,250,47,28,Teal,true),()=>Reading(d,amps?1:0));
                Label(amps?"Connect in series so current flows through the meter.":
                    "Connect in parallel across the two points you want to compare.",x,y+47,250,50,15,Sub);
            }
            else if (d.Junction)
            {
                Bind(Label("",x,y,250,36,19,Teal,true),()=>lab.circuit.fault?"Check wiring":
                    d.current>0?"Conducting":"Off");
                Label((d.kind==DeviceKind.LED?"2 V LED":"0.7 V diode")+
                    ". Red is the anode. Connect a resistor in series.",x,y+38,250,55,15,Sub);
            }
            else
            {
                float min=d.Minimum,max=d.Maximum,inc=d.kind==DeviceKind.Battery?.1f:1f;
                void Set(float v)
                {
                    d.value=Mathf.Clamp(v,min,max);
                    lab.RefreshCircuit();
                }
                Slider(x,y,d.Setting," "+d.Unit,min,max,inc,()=>d.value,Set);
                void Change(float delta)
                {
                    lab.Checkpoint(); Set(Mathf.Round((d.value+delta)*10)*.1f); lab.dirty=true;
                }
                Button(x,y+60,58,36,"","Minus",()=>Change(-inc),Bg,Ink).interactable=d.value>min;
                Label((inc<1?"0.1 ":"1 ")+d.Unit+" steps",x+60,y+60,130,36,14,Sub,false,TextAnchor.MiddleCenter);
                Button(x+192,y+60,58,36,"","Plus",()=>Change(inc),Bg,Ink).interactable=d.value<max;
            }
        }

        void CircuitDialog()
        {
            if(modal=="Readings" || modal=="Wires" || modal=="New wire") { CircuitList(); return; }
            if(modal=="Circuit trace") { CircuitTraceDialog(); return; }
            if(modal=="Circuit experiments") { ExperimentPicker(true); return; }
            float x=(w-560)/2,y=(h-510)/2;
            Panel(x,y,560,510);
            Label(modal,x+24,y+13,446,48,23,Ink,true);
            Button(x+495,y+16,44,40,"","X",()=>Open(""),Bg,Sub);
            if(modal=="My circuit")
            {
                Label("Save one circuit on this device. Saving again replaces that circuit. Your mechanics setup has its own save.",x+28,y+65,504,66,17,Sub);
                Button(x+28,y+137,504,53,"Save circuit","Save",()=>{lab.SaveCircuit();Open("");},Blue,White,17);
                Button(x+28,y+200,504,53,"Open saved circuit","FolderOpen",()=>{lab.RestoreCircuit();fold=false;Open("");},Bg,Ink,17);
                DesignTransfers(x+28,y+263,504);
                Area(x+28,y+339,504,1,Line);
                Button(x+28,y+359,504,53,"New blank circuit","Plus",()=>{lab.LoadCircuit(4);fold=false;Open("");},Bg,Ink,17);
                Button(x+28,y+422,504,53,"Export readings CSV","FileDown",()=>{lab.ExportCircuit();Open("");},Bg,Ink,17);
            }
            else
            {
                string[] tips={
                    "Pan on empty space. Right-drag to orbit. Pinch or scroll to zoom. F frames a selection. Home fits all.",
                    "Turn off Multi-select to wire on the table. Tap two terminals or drag between them. Tap a wire to remove it.",
                    "Connect an ammeter in series and a voltmeter in parallel. Tap the switch to open or close it.",
                    "At steady DC, capacitors block current and inductors have zero voltage. Try Trace in RC and RL experiments.",
                    "Use the save menu to import or export circuit designs. Choose Export for a CSV of the readings."
                };
                for(int i=0;i<tips.Length;i++)
                {
                    float top=y+75+84*i;
                    Area(x+24,top+15,32,32,Pale,16);
                    Label((i+1).ToString(),x+24,top+15,32,32,16,Blue,true,TextAnchor.MiddleCenter);
                    Label(tips[i],x+72,top,457,67,16,Ink);
                }
            }
        }

        void CircuitList()
        {
            bool wires=modal=="Wires", picking=modal=="New wire";
            var c=lab.circuit;
            int count=wires?c.wires.Count:c.parts.Count;
            const int rows=7;
            int pages=Mathf.Max(1,(count+rows-1)/rows);
            page=Mathf.Clamp(page,0,pages-1);
            float x=(w-806)/2,y=(h-560)/2;
            Panel(x,y,806,560);
            Label(picking?modal:modal+"   ·   "+count,x+24,y+10,481,51,23,Ink,true);
            Button(x+740,y+15,44,40,"","X",()=>Open(""),Bg,Sub);
            if(wires) Button(x+562,y+15,165,40,"Add wire","Plus",()=>Open("New wire"),Blue,White).interactable=c.parts.Count>0;
            else if(picking) Button(x+562,y+15,165,40,"Back to wires","ChevronLeft",()=>{lab.Wire(-1);Open("Wires");},Bg,Ink);
            else
            {
                Label(lab.GroupCount+" selected",x+222,y+15,158,40,15,Blue,true,TextAnchor.MiddleRight);
                MultiToggle(x+391,y+15,151,40);
                Button(x+562,y+15,165,40,"Export CSV","FileDown",lab.ExportCircuit,Pale,Blue);
            }
            Label(wires?"First terminal":"Component",x+31,y+69,198,32,14,Sub,true);
            if(picking)
                Label(lab.terminal<0?"Choose the first terminal":"From "+EndName(lab.terminal)+"   ·   Choose the next terminal",
                    x+245,y+69,521,32,15,Blue,true,TextAnchor.MiddleRight);
            else if(wires)
                Label("Second terminal",x+365,y+69,237,32,14,Sub,true);
            else
            {
                string[] columns={"Voltage","Current","Power"};
                for(int i=0;i<3;i++)
                    Label(columns[i],x+245+165*i,y+69,139,32,14,Sub,true,TextAnchor.MiddleRight);
            }
            if(count==0)
                Label(wires?"Tap two terminals to add your first wire.":"Add a component to start taking readings.",
                    x+72,y+197,662,96,18,Sub,false,TextAnchor.MiddleCenter);
            for(int j=0;j<rows && j+rows*page<count;j++)
            {
                int index=j+rows*page;
                float top=y+108+j*53;
                if(picking)
                {
                    var d=c.parts[index];
                    Area(x+21,top,764,48,Bg,9);
                    Icon(d.kind.ToString(),x+27,top+7,49,34,White);
                    Label(d.Title,x+84,top,233,48,16,Ink,true);
                    for(int side=0;side<2;side++)
                    {
                        int key=d.id*2+side;
                        bool first=lab.terminal<0 || lab.terminal==key;
                        Button(x+370+206*side,top+4,198,40,lab.terminal==key?"Cancel":side==0?"+   Red":"−   Black","",()=>{
                            SelectTerminal(key);
                            if(!first) Open("Wires");
                        },side==0?RedPost:BlackPost,White,15);
                    }
                }
                else if(wires)
                {
                    var wire=c.wires[index];
                    Area(x+21,top,764,48,Bg,9);
                    Area(x+222,top+22,117,4,C(0x9aadc0),2);
                    for(int side=0;side<2;side++)
                    {
                        int key=side==0?wire.a:wire.b;
                        var tint=(key&1)==0?RedPost:BlackPost;
                        Area(x+(side==0?212:331),top+15,18,18,tint,9);
                        Label(EndName(key),x+(side==0?31:365),top,180,48,16,tint,true);
                    }
                    Button(x+633,top+4,144,40,"Remove","Trash2",()=>lab.CutWire(index),White,Danger);
                }
                else
                {
                    var d=c.parts[index];
                    bool chosen=lab.IsGrouped(d.id) || d==lab.device;
                    Button(x+21,top,764,48,"","",()=>{
                        bool keepOpen=AddToSelection;
                        lab.PickDevice(d.id); fold=false;
                        if(!keepOpen) { lab.Focus(); Open(""); }
                        else lab.dirty=true;
                    },chosen?Pale:Bg,Ink);
                    Icon(d.kind.ToString(),x+27,top+7,49,34,White);
                    Label(d.Title,x+84,top,159,48,16,Ink,true);
                    for(int i=0;i<3;i++)
                        Label(Reading(d,i),x+245+165*i,top,139,48,16,Ink,true,TextAnchor.MiddleRight);
                    Icon(chosen?"Check":"ChevronRight",x+750,top+15,18,18,chosen?Blue:Sub);
                }
            }
            if(page>0) Button(x+22,y+497,141,44,"Previous","ChevronLeft",()=>{page--;lab.dirty=true;},Bg,Ink);
            if(page+1<pages) Button(x+643,y+497,141,44,"Next","ChevronRight",()=>{page++;lab.dirty=true;},Bg,Ink);
            string caption=pages>1?"Page "+(page+1)+" of "+pages:picking?"Select two terminals to connect them.":
                wires?"Each wire connects a pair of terminals.":lab.Additive?"Tap rows to select. Close the list when finished.":"Shift+click selects multiple components.";
            Label(caption,x+167,y+494,472,47,15,Sub,false,TextAnchor.MiddleCenter);
        }
    }
}
