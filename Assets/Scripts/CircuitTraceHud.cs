using System;
using System.Globalization;
using System.Text;
using UnityEngine;
using UnityEngine.UI;

namespace Fieldlab
{
    public sealed partial class Classroom
    {
        internal void ExportTrace(CircuitTrace trace)
        {
            var csv=new StringBuilder("id,component,mode,time_s,voltage_V,current_A,power_W,energy_J,charge_C\n");
            for(int i=0;i<=CircuitTrace.Steps;i++)
            {
                csv.Append(trace.target.id).Append(',').Append(trace.target.kind).Append(',').Append(trace.Mode)
                   .Append(',').Append(Reading(trace.Duration*i/CircuitTrace.Steps));
                for(int j=0;j<5;j++)
                {
                    csv.Append(',');
                    if(j<trace.Channels) csv.Append(Reading(trace.Value(i,j)));
                }
                csv.Append('\n');
            }
            SaveCsv("Fieldlab-trace",csv);
        }
    }

    public sealed partial class LabHud
    {
        static readonly string[] TraceNames={"Voltage","Current","Power","Energy","Charge"};
        static readonly string[] TraceUnits={"V","A","W","J","C"};
        bool traceDecay;
        int traceChannel;
        int traceTime=100;
        Device traceDevice;
        Circuit traceCircuit;

        static string TraceNumber(double n,bool shortForm=false) =>
            n.ToString(shortForm?"G3":"G4",CultureInfo.InvariantCulture).Replace("E-0","e-").Replace("E+0","e+");

        // Fit extreme SI exponents to a single line on narrow screens.
        static Text TraceLabel(Text text)
        {
            text.resizeTextForBestFit=true;
            text.resizeTextMinSize=10;
            text.resizeTextMaxSize=text.fontSize;
            text.verticalOverflow=VerticalWrapMode.Truncate;
            return text;
        }

        // Preview and expanded graph share the selected component, channel,
        // sample and response mode. The meter strip remains at steady DC.
        void CircuitTimePanel(float x,Device d)
        {
            var c=lab.circuit;
            if(traceCircuit!=c) { traceCircuit=c; traceDecay=false; }
            if(traceDevice!=d)
            {
                traceDevice=d;
                traceChannel=d.kind==DeviceKind.Ammeter || d.kind==DeviceKind.Inductor ? 1 :
                    d.kind==DeviceKind.Lamp ? 2 : 0;
            }

            float meters=h-81;
            Label("Time graph",x+13,439,104,33,17,Ink,true);
            if(c.fault || d.floating)
            {
                Label(c.fault ? FaultHint(c.status) : "Connect both terminals to the same circuit to graph this component.",
                    x+17,478,252,meters-482,15,c.fault?Danger:Sub,false,TextAnchor.MiddleCenter);
            }
            else
            {
                var trace=new CircuitTrace(c,d,traceDecay);
                Button(x+117,439,115,33,TraceNames[traceChannel],"RotateCw",()=>{
                    traceChannel=(traceChannel+1)%trace.Channels; lab.dirty=true;
                },Bg,Ink,14);
                Button(x+237,439,36,33,"","Expand",()=>Open("Circuit trace"),Pale,Blue);
                TracePlot(trace,x+69,484,200,meters-538,true);
                TraceMode(trace,x+13,meters-34,105,29);
            }

            Area(x+13,meters,260,1,Line);
            string Caption()
            {
                if(c.fault || d.floating) return "Steady DC";
                if(d.kind==DeviceKind.Capacitor) return "DC  ·  "+Quantity(d.Charge,"C")+"  ·  "+Quantity(d.Energy,"J");
                if(d.kind==DeviceKind.Inductor) return "DC   ·   "+Quantity(d.Energy,"J")+" stored";
                if(d.kind==DeviceKind.Thermistor || d.kind==DeviceKind.LDR) return "DC   ·   "+Quantity(d.Resistance,"Ω");
                if(d.kind==DeviceKind.Fuse) return d.tripped ? "DC   ·   Fuse tripped" : "DC   ·   Fuse intact";
                return "Steady DC";
            }
            Bind(TraceLabel(Label("",x+13,meters+3,147,29,13,Sub,true)),Caption);
            Button(x+161,meters+4,112,28,"Readings","Gauge",()=>Open("Readings"),Pale,Blue,13);
            for(int i=0;i<3;i++)
            {
                int n=i;
                var meter=Label("",x+12+88*i,meters+33,86,26,15,Ink,true,TextAnchor.MiddleCenter);
                Bind(TraceLabel(meter),()=>Reading(d,n));
            }
        }

        void TraceMode(CircuitTrace trace,float left,float top,float width,float height)
        {
            if(trace.canDischarge)
                Button(left,top,width,height,trace.Mode,"RotateCw",()=>{
                    traceDecay=!traceDecay; lab.dirty=true;
                },Pale,Blue,height<34?13:15);
            else Label(trace.tau>0 || height>=34 ? trace.Mode : "Constant",left,top,width,height,14,Teal,true);
        }

        void TracePlot(CircuitTrace trace,float left,float top,float width,float height,bool compact)
        {
            var c=lab.circuit;
            var plot=Node("Circuit response",left,top,width,height).gameObject.AddComponent<SpeedPlot>();
            plot.raycastTarget=false;
            int channel=traceChannel;
            string unit=TraceUnits[channel];
            int divisions=compact ? 1 : 4;
            int font=compact ? 11 : 13;
            float side=compact ? 58 : 94;
            var verticalTicks=new Text[divisions+1];
            var seconds=new Text[divisions+1];
            for(int i=0;i<=divisions;i++)
            {
                float f=(float)i/divisions;
                verticalTicks[i]=TraceLabel(Label("",left-side-6,top+height*f-10,side,20,font,Sub,false,TextAnchor.MiddleRight));
                seconds[i]=Label("",left+(compact?f*(width-68):f*width-54),top+height+1,compact?68:108,17,font,Sub,
                    false,!compact?TextAnchor.MiddleCenter:i==0?TextAnchor.MiddleLeft:TextAnchor.MiddleRight);
            }

            // A transparent slider over the plot supplies both pointer and
            // touch scrubbing. The plotting mesh draws the cursor itself.
            var track=Area(left-6,top-6,width+12,height+12,Color.clear,0,true);
            var path=Node("Time axis",6,0,width,height+12,track.transform);
            var slider=track.gameObject.AddComponent<Slider>();
            slider.navigation=new Navigation{mode=Navigation.Mode.None};
            slider.handleRect=Node("Time cursor",0,0,0,0,path);
            slider.maxValue=CircuitTrace.Steps;
            slider.wholeNumbers=true;
            slider.value=traceTime;
            slider.onValueChanged.AddListener(v=>traceTime=(int)v);

            var sample=compact ?
                TraceLabel(Label("",left+54,top+height+20,148,29,13,Blue,true,TextAnchor.MiddleRight)) :
                Label("",left+34,top+height+45,469,40,17,Ink,true);
            int revision=-1, inspected=-1;
            void RefreshTrace()
            {
                // Value sliders update the retained mesh during the gesture,
                // without destroying the currently pressed control.
                if(revision!=c.Revision)
                {
                    if(revision!=-1) trace=new CircuitTrace(c,trace.target,traceDecay);
                    revision=c.Revision;
                    inspected=-1;
                    plot.SetTrace(trace,channel);
                    for(int i=0;i<=divisions;i++)
                    {
                        float f=(float)i/divisions;
                        verticalTicks[i].text=TraceNumber(Mathf.Lerp(plot.Y.high,plot.Y.low,f),compact)+" "+unit;
                        seconds[i].text=TraceNumber(trace.Duration*f,compact)+" s";
                    }
                }
                if(inspected==traceTime) return;
                inspected=traceTime;
                plot.Index=traceTime;
                var time=TraceNumber(trace.Duration*traceTime/CircuitTrace.Steps,compact)+" s";
                sample.text=time+(compact ? "   ·   " : "        "+TraceNames[channel]+"    ")+
                    TraceNumber(trace.Value(traceTime,channel))+" "+unit;
            }
            bindings.Add(RefreshTrace);
            RefreshTrace();
        }

        void CircuitTraceDialog()
        {
            float x=(w-898)/2,y=(h-542)/2;
            Panel(x,y,898,542);
            Button(x+834,y+14,44,40,"","X",()=>Open(""),Bg,Sub);
            Label("Time graph",x+26,y+13,164,42,24,Ink,true);
            var c=lab.circuit;
            if(c.fault || lab.device==null || lab.device.floating)
            {
                Label("Select a connected component to plot a reading.",x+26,y+88,819,54,17,Sub);
                return;
            }
            var trace=new CircuitTrace(c,lab.device,traceDecay);
            var caption=trace.target.Title;
            if(trace.tau>0) caption+="     ·     Time constant   "+TraceNumber(trace.tau)+" s";
            Label(caption,x+198,y+16,453,40,16,Sub);
            TraceMode(trace,x+659,y+14,157,40);
            for(int i=0;i<trace.Channels;i++)
            {
                int index=i;
                Button(x+26+i*170,y+69,161,38,TraceNames[i]+" ("+TraceUnits[i]+")","",
                    ()=>{traceChannel=index;lab.dirty=true;},i==traceChannel?Pale:Bg,i==traceChannel?Blue:Ink,15);
            }
            TracePlot(trace,x+116,y+137,731,239,false);
            void Step(int delta)
            {
                traceTime=Mathf.Clamp(traceTime+delta,0,CircuitTrace.Steps);
                lab.dirty=true;
            }
            Button(x+27,y+423,45,37,"","Minus",()=>Step(-10),Bg,Ink);
            Button(x+82,y+423,45,37,"","Plus",()=>Step(10),Bg,Ink);
            Button(x+686,y+423,161,37,"Export CSV","FileDown",()=>lab.ExportTrace(trace),Pale,Blue,15);
            Label("Drag across the graph to inspect a sample. "+trace.note,x+27,y+471,847,55,14,Sub);
        }
    }
}
