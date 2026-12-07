using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Text;
using DefaultUserSettings.Plugins.Plugins;

namespace DefaultUserSettings.Plugins.Values
{
    /// <summary>
    /// Lists the admin UIs offer as values for catalogue-backed settings (managed-settings.json "editor"): time zones, locales,
    /// enabled languages, currencies, dashboards and solutions. Read per call; the UIs cache them for the page session.
    /// </summary>
    public sealed class SettingCatalogs
    {
        public sealed class TimeZone { public int Code; public string Name; public int Bias; }
        public sealed class Locale { public int Lcid; public string Name; public string Code; }
        public sealed class Record { public string Id; public string Name; public string Detail; }

        public IList<TimeZone> TimeZones { get; } = new List<TimeZone>();
        public IList<Locale> Locales { get; } = new List<Locale>();
        public IList<int> Languages { get; } = new List<int>();
        /// <summary>Detail: "ISO code|symbol".</summary>
        public IList<Record> Currencies { get; } = new List<Record>();
        /// <summary>Detail: "interactive" for interactive dashboards, else null.</summary>
        public IList<Record> Dashboards { get; } = new List<Record>();
        /// <summary>Detail: solution unique name.</summary>
        public IList<Record> Solutions { get; } = new List<Record>();

        /// <summary>
        /// {"timezones":[{"code","name","bias"}],"locales":[{"lcid","name","code"}],"languages":[lcid],
        ///  "currencies":[{"id","name","iso","symbol"}],"dashboards":[{"id","name","interactive"}],"solutions":[{"id","name","uniqueName"}]}
        /// </summary>
        public string ToJson()
        {
            string J(string s) => ResolveEffectiveSettingsApi.Json(s);
            string N(int n) => n.ToString(CultureInfo.InvariantCulture);
            string Arr<T>(IEnumerable<T> items, System.Func<T, string> one) => "[" + string.Join(",", items.Select(one)) + "]";

            var sb = new StringBuilder("{");
            sb.Append("\"timezones\":").Append(Arr(TimeZones, t => $"{{\"code\":{N(t.Code)},\"name\":{J(t.Name)},\"bias\":{N(t.Bias)}}}")).Append(',');
            sb.Append("\"locales\":").Append(Arr(Locales, l => $"{{\"lcid\":{N(l.Lcid)},\"name\":{J(l.Name)},\"code\":{J(l.Code)}}}")).Append(',');
            sb.Append("\"languages\":").Append(Arr(Languages, N)).Append(',');
            sb.Append("\"currencies\":").Append(Arr(Currencies, c =>
            {
                var parts = (c.Detail ?? "").Split(new[] { '|' }, 2);
                return $"{{\"id\":{J(c.Id)},\"name\":{J(c.Name)},\"iso\":{J(parts[0])},\"symbol\":{J(parts.Length > 1 ? parts[1] : "")}}}";
            })).Append(',');
            sb.Append("\"dashboards\":").Append(Arr(Dashboards, d => $"{{\"id\":{J(d.Id)},\"name\":{J(d.Name)},\"interactive\":{(d.Detail == "interactive" ? "true" : "false")}}}")).Append(',');
            sb.Append("\"solutions\":").Append(Arr(Solutions, s => $"{{\"id\":{J(s.Id)},\"name\":{J(s.Name)},\"uniqueName\":{J(s.Detail)}}}"));
            return sb.Append('}').ToString();
        }
    }
}
