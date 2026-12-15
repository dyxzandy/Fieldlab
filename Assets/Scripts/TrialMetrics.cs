using System.Globalization;
using System.Text;
using UnityEngine;

namespace Fieldlab
{
    internal enum TrialQuantity
    {
        Time, Distance, Kinetic, Potential, Weight, Power,
        Position, Velocity, Acceleration, AppliedForce, NetForce, Momentum, Impulse, Spin
    }

    internal readonly struct TrialChannel
    {
        public readonly TrialQuantity kind;
        // Zero denotes magnitude on vectors, 1 to 3 denote the table axes.
        public readonly int axis;
        public TrialChannel(TrialQuantity kind, int axis=0) { this.kind=kind; this.axis=axis; }

        static readonly string[] Names={
            "Time","Distance","Kinetic energy","Potential energy","Weight","Applied power",
            "Position","Velocity","Acceleration","Applied force","Net force","Momentum","Net impulse","Spin"
        };
        static readonly string[] Units={
            "s","m","J","J","N","W","m","m/s","m/s²","N","N","kg·m/s","N·s","rad/s"
        };
        public string Unit => Units[(int)kind];
        public string Title => axis!=0 ? Names[(int)kind]+" "+" XYZ"[axis] :
            kind==TrialQuantity.Velocity ? "Speed" : Names[(int)kind];
        public string Caption => Title+" ("+Unit+")";

        public float Value(in Bench.Sample s)
        {
            Vector3 v;
            switch(kind)
            {
                case TrialQuantity.Time: return s.time;
                case TrialQuantity.Distance: return s.distance;
                case TrialQuantity.Kinetic: return s.energy;
                case TrialQuantity.Potential: return s.potential;
                case TrialQuantity.Weight: return s.weight;
                case TrialQuantity.Power: return s.Power;
                case TrialQuantity.Position: v=s.position; break;
                case TrialQuantity.Velocity: v=s.velocity; break;
                case TrialQuantity.Acceleration: v=s.acceleration; break;
                case TrialQuantity.AppliedForce: v=s.appliedForce; break;
                case TrialQuantity.NetForce: v=s.NetForce; break;
                case TrialQuantity.Momentum: v=s.Momentum; break;
                case TrialQuantity.Impulse: v=s.impulse; break;
                case TrialQuantity.Spin: v=s.angularVelocity; break;
                default: return float.NaN;
            }
            return axis==0 ? v.magnitude : axis==1 ? v.x : axis==2 ? v.y : v.z;
        }

        public static bool Valid(float n) => !float.IsNaN(n) && !float.IsInfinity(n);
        public static string Format(float n,int digits=4) =>
            Valid(n) ? (n==0 ? "0" : n.ToString(digits==4?"G4":"G3",CultureInfo.InvariantCulture)) : "—";

        // Preserve the original columns and add every new channel in SI units.
        // Missing interval estimates at t=0 are empty CSV cells.
        public const string Header="id,kind,total_mass_kg,time_s,speed_m_per_s,distance_m,kinetic_energy_J,"+
            "x_m,y_m,z_m,vx_m_s,vy_m_s,vz_m_s,wx_rad_s,wy_rad_s,wz_rad_s,"+
            "ax_m_s2,ay_m_s2,az_m_s2,applied_fx_N,applied_fy_N,applied_fz_N,"+
            "net_fx_N,net_fy_N,net_fz_N,acceleration_m_s2,applied_force_N,net_force_N,"+
            "px_kg_m_s,py_kg_m_s,pz_kg_m_s,momentum_kg_m_s,"+
            "impulse_x_N_s,impulse_y_N_s,impulse_z_N_s,net_impulse_N_s,"+
            "spin_rad_s,weight_N,potential_energy_J,applied_power_W\n";

        public static void Append(StringBuilder csv, Part p, in Bench.Sample s)
        {
            void Number(float n)
            {
                csv.Append(',');
                if(Valid(n)) csv.Append(n.ToString("G8",CultureInfo.InvariantCulture));
            }
            void Components(Vector3 v) { Number(v.x); Number(v.y); Number(v.z); }
            csv.Append(p.id).Append(',').Append(p.kind);
            Number(s.mass); Number(s.time); Number(s.speed); Number(s.distance); Number(s.energy);
            Components(s.position); Components(s.velocity); Components(s.angularVelocity);
            Components(s.acceleration); Components(s.appliedForce); Components(s.NetForce);
            Number(s.acceleration.magnitude); Number(s.appliedForce.magnitude); Number(s.NetForce.magnitude);
            Components(s.Momentum); Number(s.Momentum.magnitude); Components(s.impulse); Number(s.impulse.magnitude);
            Number(s.angularVelocity.magnitude); Number(s.weight); Number(s.potential); Number(s.Power);
            csv.Append('\n');
        }
    }

    // Finite paired data only. Negative and constant values stay visible, and
    // an acceleration trace starts at its first measured interval, not at zero.
    internal struct TrialRange
    {
        public float low,high;
        public float Fraction(float n) => (n-low)/(high-low);

        public static TrialRange Fit(float min,float max,bool time)
        {
            if(!TrialChannel.Valid(min) || !TrialChannel.Valid(max)) return new TrialRange{low=0,high=1};
            if(time) return new TrialRange{low=0,high=Mathf.Max(.05f,max)};
            float peak=Mathf.Max(Mathf.Abs(min),Mathf.Abs(max));
            if(peak<1e-7f) return new TrialRange{low=-.01f,high=.01f};
            // A constant force benefits from a zero baseline. For a narrow
            // varying signal, preserve enough precision to show its variation.
            float span=max-min;
            if(span<peak*.0001f || span>peak*.4f) { min=Mathf.Min(0,min); max=Mathf.Max(0,max); }
            float pad=(max-min)*.06f;
            return new TrialRange{low=min==0?0:min-pad,high=max==0?0:max+pad};
        }
    }
}
