using DefaultUserSettings.Plugins.Values;
using Microsoft.VisualStudio.TestTools.UnitTesting;

namespace DefaultUserSettings.Plugins.Tests
{
    [TestClass]
    public class SettingCatalogsTests
    {
        [TestMethod]
        public void Empty_IsValidJsonWithAllLists()
        {
            Assert.AreEqual("{\"timezones\":[],\"locales\":[],\"languages\":[],\"currencies\":[],\"dashboards\":[],\"solutions\":[]}", new SettingCatalogs().ToJson());
        }

        [TestMethod]
        public void Entries_AreSerializedAndEscaped()
        {
            var c = new SettingCatalogs();
            c.TimeZones.Add(new SettingCatalogs.TimeZone { Code = 105, Name = "(GMT+01:00) Brussels, \"Copenhagen\"", Bias = -60 });
            c.Locales.Add(new SettingCatalogs.Locale { Lcid = 1030, Name = "Danish - Denmark", Code = "da-dk" });
            c.Languages.Add(1033);
            c.Languages.Add(1030);
            c.Currencies.Add(new SettingCatalogs.Record { Id = "c1", Name = "Danish Krone", Detail = "DKK|kr." });
            c.Dashboards.Add(new SettingCatalogs.Record { Id = "d1", Name = "Sales", Detail = "interactive" });
            c.Dashboards.Add(new SettingCatalogs.Record { Id = "d2", Name = "Service" });
            c.Solutions.Add(new SettingCatalogs.Record { Id = "s1", Name = "Default User Settings", Detail = "DefaultUserSettings" });

            Assert.AreEqual(
                "{\"timezones\":[{\"code\":105,\"name\":\"(GMT+01:00) Brussels, \\\"Copenhagen\\\"\",\"bias\":-60}]," +
                "\"locales\":[{\"lcid\":1030,\"name\":\"Danish - Denmark\",\"code\":\"da-dk\"}]," +
                "\"languages\":[1033,1030]," +
                "\"currencies\":[{\"id\":\"c1\",\"name\":\"Danish Krone\",\"iso\":\"DKK\",\"symbol\":\"kr.\"}]," +
                "\"dashboards\":[{\"id\":\"d1\",\"name\":\"Sales\",\"interactive\":true},{\"id\":\"d2\",\"name\":\"Service\",\"interactive\":false}]," +
                "\"solutions\":[{\"id\":\"s1\",\"name\":\"Default User Settings\",\"uniqueName\":\"DefaultUserSettings\"}]}",
                c.ToJson());
        }
    }
}
