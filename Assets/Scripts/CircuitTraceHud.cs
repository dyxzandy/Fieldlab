using System;
using System.Globalization;
using UnityEngine;

namespace Fieldlab
{
    public sealed partial class LabHud
    {
        bool traceDecay;
        int traceChannel;
        int traceTime=100;

        // The analytic series response requires the original topology.
        // Battery, resistance and storage values may all be edited.
        static bool SameTraceLayout(Circuit c)
        {
            if (c.lesson!=5 && c.lesson!=6) return false;
            var reference=Circuit.Preset(c.lesson);
            if(c.parts.Count!=reference.parts.Count || c.wires.Count!=reference.wires.Count)return false;
            foreach(var p in reference.parts)
                if(c.Find(p.id)?.kind!=p.kind)return false;
            foreach(var lead in reference.wires)
                if(!c.wires.Exists(k=>(lead.a==k.a && lead.b==k.b)||(lead.a==k.b && lead.b==k.a)))return false;
            return true;
        }

        void CircuitTraceDialog()
        {
            float x=(w-898)/2,y=(h-542)/2;
            Panel(x,y,898,542);
            Button(x+834,y+14,44,40,"","X",()=>Open(""),Bg,Sub);
            Label("Time graph",x+26,y+13,360,42,24,Ink,true);
            var c=lab.circuit;
            if(!SameTraceLayout(c))
            {
                Label("Restore the RC or RL setup to use the series response graph.",x+26,y+88,819,54,17,Sub);
                return;
            }
            bool cap=c.lesson==5;
            double voltage=c.Find(1).value,r=c.Find(2).value,storage=c.Find(6).value*(cap?1e-6:.001);
            double tau=cap?r*storage:storage/r;
            string N(double n)=>n.ToString("G4",CultureInfo.InvariantCulture);
            double Response(double t)
            {
                double decay=Math.Exp(-t),fraction=traceDecay?decay:1-decay;
                double current=voltage/r*(cap?(traceDecay?-decay:decay):fraction);
                double volts=voltage*(cap?fraction:(traceDecay?-decay:decay));
                if(traceChannel==0)return volts;
                if(traceChannel==1)return current;
                return .5*storage*(cap?volts*volts:current*current);
            }
            Label((cap?"RC   •   R × C":"RL   •   L / R")+"  =  "+N(tau)+" s",x+224,y+16,349,40,16,Sub);
            Button(x+605,y+14,211,40,traceDecay?"Discharge":"Energize","RotateCw",()=>{
                traceDecay=!traceDecay; lab.dirty=true;
            },Pale,Blue);
            string[] labels={"Voltage (V)","Current (A)","Stored energy (J)"};
            for(int i=0;i<3;i++){
                int index=i;
                Button(x+26+i*212,y+69,201,38,labels[i],"",()=>{traceChannel=index;lab.dirty=true;},
                    i==traceChannel?Pale:Bg,i==traceChannel?Blue:Ink,15);
            }
            double lo=Math.Min(0,Math.Min(Response(0),Response(5))),hi=Math.Max(0,Math.Max(Response(0),Response(5)));
            if(hi<=lo)hi=lo+1;
            var plot=Node("Series response",x+116,y+137,731,239).gameObject.AddComponent<DiagramsHud>();
            plot.raycastTarget=false;
            Vector2 Point(int i)=>new Vector2(731f*i/500,(float)(239*(hi-Response(i*.01))/(hi-lo)));
            for(int i=0;i<=5;i++)
            {
                float px=731f*i/5,py=239f*i/5;
                plot.Stroke(new Vector2(px,0),new Vector2(px,239),Line,1);
                plot.Stroke(new Vector2(0,py),new Vector2(731,py),Line,1);
                Label(N(i*tau)+" s",x+61+px,y+385,110,22,13,Sub,false,TextAnchor.MiddleCenter);
                Label(N(hi-(hi-lo)*i/5),x+8,y+126+py,98,22,13,Sub,false,TextAnchor.MiddleRight);
            }
            for(int i=1;i<=500;i++)plot.Stroke(Point(i-1),Point(i),Blue,2.5f);
            plot.Dot(Point(traceTime),6,Blue);
            Button(x+27,y+426,45,35,"","Minus",()=>{traceTime=Math.Max(0,traceTime-10);lab.dirty=true;},Bg,Ink);
            Button(x+82,y+426,45,35,"","Plus",()=>{traceTime=Math.Min(500,traceTime+10);lab.dirty=true;},Bg,Ink);
            Label(N(traceTime*.01*tau)+" s     "+labels[traceChannel]+"    "+N(Response(traceTime*.01)),x+152,y+422,700,44,17,Ink,true);
            Label("Ideal series response at the current component values. Energize starts at zero. Discharge starts from steady DC.",
                x+27,y+475,847,50,14,Sub);
        }
    }
}
