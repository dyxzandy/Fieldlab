using UnityEngine;
using UnityEngine.UI;

namespace Fieldlab
{
    public sealed partial class LabHud
    {
        TrialChannel horizontal=new TrialChannel(TrialQuantity.Time);
        TrialChannel vertical=new TrialChannel(TrialQuantity.Velocity);
        bool editHorizontal;
        int inspectAt;

        SpeedPlot TrialGraph(Part body,float x,float y,float width,float height,bool compact)
        {
            int font=compact?11:13;
            int side=compact?49:78;
            var graph=Node("Trial graph",x,y,width,height).gameObject.AddComponent<SpeedPlot>();
            graph.raycastTarget=false;
            graph.Bind(lab.bench,body,horizontal,vertical);
            bindings.Add(graph.Refresh);
            string Tick(float n)=>TrialChannel.Format(n,compact?3:4);
            Bind(Label("",x-side-6,y-10,side,20,font,Sub,false,TextAnchor.MiddleRight),()=>Tick(graph.Y.high));
            Bind(Label("",x-side-6,y+height-10,side,20,font,Sub,false,TextAnchor.MiddleRight),()=>Tick(graph.Y.low));
            Bind(Label("",x,y+height+3,side+8,20,font,Sub),()=>Tick(graph.X.low));
            Bind(Label("",x+width-side-8,y+height+3,side+8,20,font,Sub,false,TextAnchor.MiddleRight),()=>Tick(graph.X.high));
            if(!compact)
            {
                for(int i=1;i<4;i++)
                {
                    float t=i*.25f;
                    Bind(Label("",x-side-6,y+height*(1-t)-10,side,20,font,Sub,false,TextAnchor.MiddleRight),
                        ()=>Tick(Mathf.Lerp(graph.Y.low,graph.Y.high,t)));
                    Bind(Label("",x+width*t-42,y+height+3,84,20,font,Sub,false,TextAnchor.MiddleCenter),
                        ()=>Tick(Mathf.Lerp(graph.X.low,graph.X.high,t)));
                }
            }
            return graph;
        }

        void LivePlot(Part tracked,float x,float y,float height)
        {
            void Inspect()
            {
                inspectAt=lab.bench.Readings(tracked).Count-1;
                editHorizontal=false;
                Open("Graph");
            }
            var samples=lab.bench.Readings(tracked);
            Button(x+14,y+173,258,39,"","",Inspect,Pale,Blue);
            Label(vertical.Title,x+24,y+173,121,39,13,Blue,true);
            Bind(Label("",x+139,y+173,102,39,12,Blue,true,TextAnchor.MiddleRight),()=>
                TrialChannel.Format(vertical.Value(samples[samples.Count-1]),3)+" "+vertical.Unit);
            Icon("Expand",x+245,y+184,17,17,Blue);
            Button(x+9,y+216,266,height-222,"","",Inspect,Color.clear,Blue);
            TrialGraph(tracked,x+64,y+228,201,height-279,true);
            Label(horizontal.Caption,x+30,y+height-28,230,22,12,Sub,true,TextAnchor.MiddleCenter);
        }

        void GraphDialog()
        {
            var body=lab.Tracked;
            float x=(w-1016)*.5f,y=(h-624)*.5f;
            Panel(x,y,1016,624);
            Label("Trial graph",x+25,y+13,167,45,24,Ink,true);
            Button(x+952,y+15,44,42,"","X",()=>Open(""),Bg,Sub);
            if(body==null) return;
            Label(body.Title+"    /    "+(body.mass+body.payload).ToString("0.###")+" kg",
                x+195,y+14,356,43,16,Sub);
            Button(x+727,y+15,206,42,"Export trial CSV","FileDown",lab.Export,Pale,Blue,15);
            Area(x+20,y+69,976,1,Line);
            Area(x+608,y+89,1,514,Line);
            Label(vertical.Caption,x+27,y+83,384,29,16,Blue,true);
            var graph=TrialGraph(body,x+101,y+127,479,253,false);
            Label(horizontal.Caption,x+101,y+400,479,28,15,Sub,true,TextAnchor.MiddleCenter);
            var samples=lab.bench.Readings(body);
            inspectAt=Mathf.Clamp(inspectAt,0,samples.Count-1);
            graph.Index=inspectAt;
            Area(x+25,y+442,559,68,Bg,10);
            void Reading(TrialChannel q,float left,float width)
            {
                Label(q.Title,x+left,y+447,width,24,13,Sub);
                Bind(Label("",x+left,y+470,width,32,16,Ink,true),()=>
                    TrialChannel.Format(q.Value(samples[inspectAt]))+" "+q.Unit);
            }
            if(horizontal.kind==TrialQuantity.Time || vertical.kind==TrialQuantity.Time)
            {
                Reading(horizontal,42,242);
                Reading(vertical,317,242);
            }
            else
            {
                Reading(new TrialChannel(TrialQuantity.Time),42,111);
                Reading(horizontal,177,171);
                Reading(vertical,378,194);
            }
            var track=Area(x+25,y+515,559,42,Color.clear,0,true);
            Area(11,18,537,6,Line,3,false,track.transform);
            var path=Node("Handle area",11,0,537,42,track.transform);
            var handle=Area(0,0,21,21,Blue,10,false,path);
            handle.rectTransform.pivot=Vector2.one*.5f;
            handle.rectTransform.sizeDelta=new Vector2(21,-21);
            var slider=track.gameObject.AddComponent<Slider>();
            slider.handleRect=handle.rectTransform;
            slider.targetGraphic=handle;
            slider.navigation=new Navigation{mode=Navigation.Mode.None};
            slider.wholeNumbers=true;
            slider.maxValue=Mathf.Max(1,samples.Count-1);
            slider.interactable=samples.Count>1;
            slider.value=inspectAt;
            slider.onValueChanged.AddListener(v=>{inspectAt=(int)v;graph.Index=inspectAt;});
            Label("Drag to inspect samples. Acceleration and net force use velocity changes over each interval. Both are blank at the start.",
                x+27,y+558,555,49,14,Sub);

            float left=x+628;
            void Axis(bool horizontalAxis,float px,string label)
            {
                bool on=horizontalAxis==editHorizontal;
                Button(px,y+85,178,42,label,"",()=>{editHorizontal=horizontalAxis;lab.dirty=true;},
                    on?Blue:Bg,on?White:Sub);
            }
            Axis(false,left,"Vertical axis");
            Axis(true,left+187,"Horizontal axis");
            var selected=editHorizontal?horizontal:vertical;
            void Option(TrialQuantity quantity,int axis,string title,float px,float py,float width)
            {
                bool on=quantity==selected.kind && axis==selected.axis;
                Button(px,py,width,38,title,"",()=>{
                    var choice=new TrialChannel(quantity,axis);
                    if(editHorizontal) horizontal=choice; else vertical=choice;
                    lab.dirty=true;
                },on?Pale:Bg,on?Blue:Ink,14);
            }
            for(int i=0;i<6;i++)
            {
                var q=(TrialQuantity)i;
                Option(q,0,new TrialChannel(q).Title,left+i%2*187,y+139+(i/2)*44,178);
            }
            for(int i=0;i<8;i++)
            {
                var q=(TrialQuantity)((int)TrialQuantity.Position+i);
                float top=y+280+i*42;
                string title=q==TrialQuantity.Velocity?"Velocity":new TrialChannel(q).Title;
                Label(title,left,top,140,38,15,Sub,true);
                if(q!=TrialQuantity.Position) Option(q,0,q==TrialQuantity.Velocity?"Speed":"Mag.",left+142,top,66);
                for(int a=1;a<=3;a++) Option(q,a," XYZ"[a].ToString(),left+214+(a-1)*52,top,46);
            }
        }
    }
}
