using System;
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.UI;

namespace Fieldlab
{
    public sealed partial class Classroom
    {
        internal void ExportMagnetic(MagneticField field) => SaveCsv("Fieldlab-magnetic-field",field.SweepCsv());
    }

    public sealed partial class LabHud
    {
        readonly MagneticField magnets=new MagneticField();
        bool showVectors=true;
        int fieldMetric;

        static string FieldNumber(float value)
        {
            if(Mathf.Abs(value)<.00001f) return "0";
            return value.ToString(Mathf.Abs(value)<.01f?"0.##E+0":Mathf.Abs(value)<10?"0.###":"0.##");
        }

        static string FieldPosition(Vector2 p) => "X "+(p.x*100).ToString("0.0")+" cm    Y "+(p.y*100).ToString("0.0")+" cm";

        // The XY map is a full-screen tool like the diagram sheet. Pausing the
        // underlying bench retains its trial, AR anchor, undo stack and wiring.
        void Magnetism()
        {
            Area(-w,-h,w*3,h*3,Bg,0,true);
            WorkspaceHeader();
            void Preset(int index)
            {
                magnets.Reset(index);
                lab.dirty=true;
            }
            string[] presets={"Bar magnet","Opposite poles","Like poles","Wire","Blank"};
            float[] widths={96,117,87,51,58};
            float next=356;
            for(int i=0;i<presets.Length;i++)
            {
                int index=i;
                bool active=i==magnets.preset;
                Button(next,14,widths[i],45,presets[i],"",()=>Preset(index),active?Pale:Bg,active?Blue:Ink,14);
                next+=widths[i]+6;
            }
            Button(w-342,14,100,45,"Reset","RotateCcw",()=>Preset(magnets.preset),Bg,Ink,14);
            Button(w-234,14,162,45,"Export scan CSV","FileDown",()=>lab.ExportMagnetic(magnets),Blue,White,14);
            Button(w-64,14,47,45,"","X",()=>Open(""),Bg,Ink);

            float panelWidth=w-348, panelHeight=h-108;
            Panel(16,91,panelWidth,panelHeight);
            Icon("Magnet",36,116,23,23,Blue);
            Label("Magnetic field",68,103,175,46,20,Ink,true);
            float toolX=16+panelWidth-446;
            void Add(bool wire) { magnets.Add(wire); lab.dirty=true; }
            bool room=magnets.sources.Count<MagneticField.Capacity;
            Button(toolX,106,145,41,"Add magnet","Plus",()=>Add(false),Pale,Blue).interactable=room;
            Button(toolX+153,106,124,41,"Add wire","Plus",()=>Add(true),Pale,Blue).interactable=room;
            Button(toolX+286,106,142,41,showVectors?"Hide vectors":"Show vectors","ArrowUpRight",
                ()=>{ showVectors=!showVectors; lab.dirty=true; },Bg,Ink,14);

            var redraw=new List<Action>();
            void RefreshField() { foreach(var action in redraw) action(); }
            float pixels=Mathf.Min((panelWidth-80)/1.2f,(panelHeight-201)/.6f);
            float mapW=1.2f*pixels, mapH=.6f*pixels;
            float cx=16+panelWidth*.5f, cy=91+panelHeight*.5f-7;
            float left=cx-mapW*.5f, top=cy-mapH*.5f;
            Area(left,top,mapW,mapH,DiagramPaper);
            var map=Node("Magnetic field",left,top,mapW,mapH).gameObject.AddComponent<MagneticMap>();
            map.model=magnets;
            map.changed=RefreshField;
            map.vectors=showVectors;
            redraw.Add(map.SetVerticesDirty);
            Label("+Y",left-37,top-11,31,22,13,Sub,true,TextAnchor.MiddleRight);
            Label("+X",left+mapW+7,cy-11,30,22,13,Sub,true);
            foreach(var s in magnets.sources)
            {
                if(s.wire) continue;
                for(int side=-1;side<=1;side+=2)
                {
                    int sign=side;
                    var letter=Label(sign==1?"N":"S",0,0,21,21,16,White,true,TextAnchor.MiddleCenter);
                    redraw.Add(()=>{
                        var p=s.center+s.Axis*(s.length*.31f*sign);
                        letter.enabled=(p-magnets.probe).magnitude*pixels>29;
                        letter.rectTransform.anchoredPosition=new Vector2(cx+p.x*pixels-10.5f,-cy+p.y*pixels+10.5f);
                    });
                }
            }

            float bottom=91+panelHeight;
            Area(35,bottom-77,panelWidth-38,1,Line);
            Label("Drag a source or the compass. Tap the grid to move the probe.",36,bottom-69,panelWidth-212,29,15,Ink,true);
            Label("10 cm per square",16+panelWidth-188,bottom-69,168,29,14,Sub,true,TextAnchor.MiddleRight);
            Label("The red tip follows the field. The dashed line marks the scan. Bar readings use an external field model.",
                36,bottom-40,panelWidth-40,26,14,Sub);

            MagneticSources(w-302,91,redraw,RefreshField);
            MagneticProbe(w-302,425,h-442,redraw,RefreshField);
            RefreshField();
        }

        void MagneticSources(float x,float y,List<Action> redraw,Action refresh)
        {
            Panel(x,y,286,320);
            if(magnets.sources.Count==0)
            {
                Label("No sources",x+18,y+12,250,39,19,Ink,true);
                Label("Add a magnet or a current-carrying wire to measure its field.",x+18,y+58,250,86,16,Sub);
                return;
            }
            void Cycle(int delta)
            {
                int count=magnets.sources.Count;
                magnets.selected=(magnets.selected+count+delta)%count;
                refresh();
            }
            if(magnets.sources.Count>1)
            {
                Button(x+180,y+10,41,40,"","ChevronLeft",()=>Cycle(-1),Bg,Ink);
                Button(x+228,y+10,41,40,"","ChevronRight",()=>Cycle(1),Bg,Ink);
            }

            // Prebuild each inspector so touching a different source while
            // dragging never invalidates the map's captured pointer.
            for(int i=0;i<magnets.sources.Count;i++)
            {
                var source=magnets.sources[i];
                int index=i;
                var parent=layer;
                layer=Node("Source "+(i+1),x,y,286,320);
                var group=layer.gameObject;
                Label((source.wire?"Wire ":"Bar magnet ")+(index+1),18,10,161,40,19,Ink,true);
                var location=Label("",18,48,250,22,14,Sub);
                redraw.Add(()=>{
                    if(group.activeSelf!=(index==magnets.selected)) group.SetActive(index==magnets.selected);
                    location.text=FieldPosition(source.center);
                });
                void ChangeGeometry() { source.Move(source.center); refresh(); }
                if(source.wire)
                {
                    Slider(18,80,"Current"," A",-20,20,.01f,()=>source.current,v=>{source.current=v; refresh();},
                        false,v=>Quantity(v,"A"));
                    var direction=Label("",18,139,250,32,16,Ink,true);
                    redraw.Add(()=>direction.text=source.current==0?"No current":source.current>0?
                        "Dot · Out of the page":"Cross · Into the page");
                    Label("Long wire  ·  1.2 cm radius",18,170,250,27,14,Sub);
                    // Copy one signed reading. Editing or reversing this wire
                    // never mutates the circuit, and fractional mA are retained.
                    var meter=lab.device?.kind==DeviceKind.Ammeter?lab.device:
                        lab.circuit?.parts.Find(d=>d.kind==DeviceKind.Ammeter);
                    string copy=meter==null?"Use ammeter":"Use "+meter.Title.ToLowerInvariant();
                    if(meter!=null && !lab.circuit.fault) copy+="  ·  "+Quantity(meter.current,"A");
                    Button(18,205,250,44,copy,"",()=>{
                        if(meter==null) lab.Notify("Add an ammeter in Circuits first.");
                        else if(lab.circuit.fault) lab.Notify("Fix the circuit before using its reading.");
                        else if(Math.Abs(meter.current)>20) lab.Notify("The wire accepts currents from −20 to +20 A.");
                        else
                        {
                            source.current=(float)meter.current;
                            lab.Notify("Copied "+Quantity(meter.current,"A")+" from "+meter.Title+".");
                            lab.dirty=true;
                        }
                    },Bg,Ink,14);
                }
                else
                {
                    Slider(18,77,"Pole strength"," A·m",.1f,20,.1f,()=>source.strength,v=>{source.strength=v;refresh();},false);
                    Slider(18,137,"North angle","°",0,359,1,()=>source.degrees,v=>{source.degrees=(int)v;ChangeGeometry();},false);
                    Slider(18,197,"Length"," cm",8,50,1,()=>source.length*100,v=>{source.length=v*.01f;ChangeGeometry();},false);
                }
                Button(18,264,192,41,source.wire?"Reverse current":"Flip poles","FlipHorizontal2",
                    ()=>{source.Reverse(); lab.dirty=true;},Pale,Blue,15);
                Button(220,264,48,41,"","Trash2",()=>{
                    magnets.sources.RemoveAt(index);
                    magnets.selected=Mathf.Max(0,index-1);
                    lab.dirty=true;
                },Blush,Danger);
                layer=parent;
            }
        }

        void MagneticProbe(float x,float y,float height,List<Action> redraw,Action refresh)
        {
            Panel(x,y,286,height);
            Icon("Compass",x+17,y+18,21,21,Teal);
            Label("Probe",x+45,y+9,78,37,19,Ink,true);
            var reading=Label("",x+125,y+9,144,37,18,Teal,true,TextAnchor.MiddleRight);
            var location=Label("",x+18,y+44,175,23,14,Sub);
            var bearing=Label("",x+194,y+44,74,23,14,Sub,true,TextAnchor.MiddleRight);
            var components=Label("",x+18,y+67,250,24,14,Ink,true);
            Button(x+18,y+97,86,34,magnets.vertical?"Scan Y":"Scan X","ArrowUpDown",()=>{
                magnets.vertical=!magnets.vertical;
                lab.dirty=true;
            },Bg,Ink,14);
            string[] names={"|B|","Bx","By"};
            for(int i=0;i<names.Length;i++)
            {
                int index=i;
                bool selected=i==fieldMetric;
                Button(x+111+i*54,y+97,49,34,names[i],"",()=>{ fieldMetric=index; lab.dirty=true; },
                    selected?Pale:Bg,selected?Blue:Ink,14);
            }
            float top=y+146, graphHeight=height-179;
            var max=Label("",x+6,top-10,62,21,12,Sub,false,TextAnchor.MiddleRight);
            var min=Label("",x+6,top+graphHeight-10,62,21,12,Sub,false,TextAnchor.MiddleRight);
            Area(x+74,top,193,graphHeight,DiagramPaper);
            var plot=Node("Magnetic field scan",x+74,top,193,graphHeight).gameObject.AddComponent<MagneticMap>();
            plot.model=magnets;
            plot.changed=refresh;
            plot.profile=new float[MagneticField.Intervals+1];
            string limit=magnets.vertical?"30":"60";
            Label("µT",x+18,top+graphHeight*.5f-10,44,20,12,Sub,true,TextAnchor.MiddleRight);
            Label("−"+limit,x+74,top+graphHeight+3,46,21,12,Sub);
            Label(magnets.vertical?"Y (cm)":"X (cm)",x+130,top+graphHeight+3,80,21,12,Sub,true,TextAnchor.MiddleCenter);
            Label("+"+limit,x+216,top+graphHeight+3,51,21,12,Sub,false,TextAnchor.MiddleRight);
            redraw.Add(()=>{
                var b=magnets.At(magnets.probe);
                reading.text=FieldNumber(b.magnitude)+" µT";
                location.text=FieldPosition(magnets.probe);
                bearing.text=MagneticField.Direction(b)?.ToString("0.#°")??"—";
                components.text="Bx  "+FieldNumber(b.x)+" µT      By  "+FieldNumber(b.y)+" µT";
                plot.low=plot.high=0;
                for(int i=0;i<plot.profile.Length;i++)
                {
                    var sample=magnets.At(magnets.SampleAt(i));
                    float v=fieldMetric==0?sample.magnitude:fieldMetric==1?sample.x:sample.y;
                    plot.profile[i]=v;
                    plot.low=Mathf.Min(plot.low,v);
                    plot.high=Mathf.Max(plot.high,v);
                }
                if(plot.high-plot.low<.00001f) plot.high=1;
                max.text=FieldNumber(plot.high);
                min.text=FieldNumber(plot.low);
                plot.SetVerticesDirty();
            });
        }
    }
}
