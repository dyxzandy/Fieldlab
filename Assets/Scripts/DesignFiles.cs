using System;
using System.IO;
using System.Collections.Generic;
using UnityEngine;

namespace Fieldlab
{
    // Version 1 uses Unity table coordinates, integer enum IDs and SI units.
    // Only the chosen workspace is read. Runtime telemetry is never imported.
    [Serializable]
    public sealed class DesignFile
    {
        public string format;
        public int version;
        public string workspace;
        public Experiment mechanics;
        public Circuit circuit;
        public const int ByteLimit = 1024*1024;

        static void Require(bool ok)
        {
            if (!ok) throw new InvalidDataException("Invalid Fieldlab design.");
        }

        static bool Within(float x, float lo, float hi) => x>=lo && x<=hi;

        public void Validate()
        {
            Require(format=="Fieldlab" && version==1);
            var ids=new HashSet<int>();
            if (workspace=="circuits")
            {
                var c=circuit;
                Require(c!=null && c.lesson>=0 && c.lesson<Circuit.Names.Length && c.parts!=null &&
                    c.wires!=null && c.parts.Count<=40 && c.wires.Count<=240);
                foreach(var p in c.parts)
                {
                    Require(p!=null && ids.Add(p.id) && p.id>0 && p.id<=1000000 &&
                        Enum.IsDefined(typeof(DeviceKind),p.kind) && p.yaw>=0 && p.yaw<360 &&
                        Mathf.Abs(p.x)<=Circuit.CanvasLimit && Mathf.Abs(p.z)<=Circuit.CanvasLimit);
                    Require(p.ValidateSize());
                    Require(Within(p.value,0,10000));
                    if(p.Adjustable) Require(Within(p.value,p.Minimum,p.Maximum));
                    if(p.Junction) Require(p.value==0);
                }
                var wires=new HashSet<long>();
                foreach(var w in c.wires)
                    Require(w!=null && w.a!=w.b && ids.Contains(w.a/2) && ids.Contains(w.b/2) &&
                        wires.Add(((long)Math.Min(w.a,w.b)<<32) | (uint)Math.Max(w.a,w.b)));
                c.Solve();
                return;
            }
            Require(workspace=="mechanics");
            var e=mechanics;
            Require(e!=null && e.parts!=null && e.parts.Count<=Experiment.Limit &&
                e.lesson>=0 && e.lesson<Experiment.Names.Length &&
                Within(e.gravity,0,20) && Within(e.gravityX,-15,15) && Within(e.gravityZ,-15,15) &&
                Within(e.friction,0,1) && Within(e.bounce,0,1));
            foreach(var p in e.parts)
            {
                Require(p!=null && ids.Add(p.id) && p.id>0 && p.id<=1000000 &&
                    Enum.IsDefined(typeof(Kind),p.kind) && Mathf.Abs(p.x)<=Experiment.CanvasLimit && Mathf.Abs(p.z)<=Experiment.CanvasLimit &&
                    Within(p.scale,.25f,3f) && Within(p.tilt,-180,180) && Within(p.roll,-180,180) &&
                    Within(p.lift,0,Experiment.MaxLift) && Within(p.drag,0,5) && Within(p.gravityScale,0,2) &&
                    Within(p.width,0,6) && Within(p.height,0,10) &&
                    Within(p.length,0,p.Link ? 30000 : 6) && Within(p.angle,0,80) && Within(p.mu,0,1) &&
                    Within(p.bounce,-1,1) && Within(p.mass,0,10) && p.locks>=0 && p.locks<=63 &&
                    Within(p.force,-10,10) && Within(p.upForce,-10,10) && Within(p.sideForce,-10,10) &&
                    Within(p.speed,-4,4) && Within(p.upSpeed,-4,4) && Within(p.sideSpeed,-4,4) &&
                    Within(p.spinX,-1080,1080) && Within(p.spinY,-1080,1080) && Within(p.spinZ,-1080,1080) &&
                    Within(p.stiffness,0,120) && Within(p.damping,0,6));
                if(p.Moving) Require(p.mass>0);
            }
            foreach(var p in e.parts)
            {
                if(p.mount!=0)
                {
                    var host=e.Find(p.mount);
                    Require(p.kind==Kind.Mass && host!=null && (host.kind==Kind.Block || host.kind==Kind.Cart));
                }
                if(!p.Link) continue;
                var a=e.Find(p.a);var b=e.Find(p.b);
                Require(a!=null && b!=null && a!=b && !a.Link && !b.Link &&
                    a.kind!=Kind.Gate && b.kind!=Kind.Gate && p.length>0);
            }
            e.Layout();
        }
    }

    public sealed partial class Classroom
    {
        public void ExportDesign() => hud.Transfer(false);
        public void ImportDesign() => hud.Transfer(true);
        internal string DesignJson() => JsonUtility.ToJson(new DesignFile {
            format="Fieldlab",version=1,workspace=circuits?"circuits":"mechanics",
            mechanics=circuits?null:experiment,circuit=circuits?circuit:null
        },true);
        internal void AcceptDesign(string text)
        {
            if (string.IsNullOrEmpty(text) || text.Length>DesignFile.ByteLimit) throw new InvalidDataException();
            // SVG exchange reads data only. No drawing, script or remote reference is loaded.
            const string tag="<metadata id=\"fieldlab\">";
            int start=text.IndexOf(tag,StringComparison.Ordinal);
            if(start>=0)
            {
                start+=tag.Length;
                int end=text.IndexOf("</metadata>",start,StringComparison.Ordinal);
                if(end<0) throw new InvalidDataException();
                text=text.Substring(start,end-start);
            }
            var data=JsonUtility.FromJson<DesignFile>(text);
            if (data==null) throw new InvalidDataException();
            data.Validate();
            if ((data.workspace=="circuits")!=circuits) SwapLab();
            if(circuits) { Checkpoint(); SetCircuit(data.circuit); Home(); }
            else { if(!Editing)ResetTrial(); Load(data.mechanics); }
            Notify("Opened "+data.workspace+" design. Undo restores the previous design.");
        }
    }

    public sealed partial class LabHud
    {
        string FileTitle => (lab.circuits?"Fieldlab-circuits":"Fieldlab-mechanics") + ".json";
        string TransferPath => Path.Combine(Application.persistentDataPath,FileTitle);
        public void Transfer(bool input) => Open(input?"Import design":"Export design");
        void FileAction(bool input, bool clipboard)
        {
            string path=TransferPath;
            if(!clipboard)
            {
#if UNITY_EDITOR
                path=input?UnityEditor.EditorUtility.OpenFilePanel("Import Fieldlab JSON or SVG",Application.persistentDataPath,""):
                    UnityEditor.EditorUtility.SaveFilePanel("Export Fieldlab design",Application.persistentDataPath,FileTitle,"json");
                if(string.IsNullOrEmpty(path))return;
#endif
            }
            try
            {
                if(input)
                {
                    if(!clipboard && new FileInfo(path).Length>DesignFile.ByteLimit) throw new InvalidDataException();
                    lab.AcceptDesign(clipboard?GUIUtility.systemCopyBuffer:File.ReadAllText(path));
                }
                else if(clipboard)
                {
                    GUIUtility.systemCopyBuffer=lab.DesignJson();
                    lab.Notify("Design JSON copied.");
                }
                else
                {
                    File.WriteAllText(path,lab.DesignJson());
                    Debug.Log("Design saved to "+path);
                    lab.Notify("Saved "+Path.GetFileName(path));
                }
                Open("");
            }
            catch(Exception ex)
            {
                Debug.LogWarning("Fieldlab file error: "+ex.Message);
                lab.Notify(input?"Could not read a valid Fieldlab design.":"Could not export the design.");
            }
        }
        void TransferDialog()
        {
            bool input=modal=="Import design";
            float x=w/2-274,y=h/2-191;
            Panel(x,y,548,382);
            Label(modal,x+26,y+12,430,48,23,Ink,true);
            Button(x+480,y+16,44,40,"","X",()=>Open(""),Bg,Sub);
            string details=input?"Choose a Fieldlab JSON or SVG file or paste the full design from the clipboard. This opens its workspace and replaces the current design there.":
                "Export this setup as an editable JSON file, or copy it to the clipboard. The file works in Unity and the browser lab.";
#if !UNITY_EDITOR
            details+=" The file button uses "+FileTitle+" in app storage. Export replaces that file.";
#endif
            Label(details,x+27,y+69,494,110,16,Sub);
            Button(x+26,y+195,496,64,input?"Open design file":"Save JSON file",input?"FolderOpen":"Save",
                ()=>FileAction(input,false),Blue,White,18);
            Button(x+26,y+273,496,64,input?"Paste JSON from clipboard":"Copy JSON to clipboard","Copy",
                ()=>FileAction(input,true),Bg,Ink,17);
        }
    }
}
