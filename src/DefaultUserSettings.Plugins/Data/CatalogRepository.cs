using System;
using System.Linq;
using DefaultUserSettings.Plugins.Values;
using Microsoft.Crm.Sdk.Messages;
using Microsoft.Xrm.Sdk;
using Microsoft.Xrm.Sdk.Query;

namespace DefaultUserSettings.Plugins.Data
{
    /// <summary>Reads the value catalogues for the admin UIs (jhrb_GetSettingCatalogs). Small system tables; one page each.</summary>
    public sealed class CatalogRepository
    {
        private const int DashboardType = 0;
        private const int InteractiveDashboardType = 10;
        private readonly IOrganizationService _svc;

        public CatalogRepository(IOrganizationService svc)
        {
            _svc = svc;
        }

        public SettingCatalogs Load()
        {
            var c = new SettingCatalogs();

            var tz = new QueryExpression("timezonedefinition") { ColumnSet = new ColumnSet("timezonecode", "userinterfacename", "bias") };
            tz.AddOrder("bias", OrderType.Descending);
            tz.AddOrder("userinterfacename", OrderType.Ascending);
            foreach (var e in _svc.RetrieveMultiple(tz).Entities)
                c.TimeZones.Add(new SettingCatalogs.TimeZone { Code = e.GetAttributeValue<int>("timezonecode"), Name = e.GetAttributeValue<string>("userinterfacename"), Bias = e.GetAttributeValue<int>("bias") });

            var ll = new QueryExpression("languagelocale") { ColumnSet = new ColumnSet("localeid", "name", "code") };
            ll.Criteria.AddCondition("statecode", ConditionOperator.Equal, 0);
            ll.AddOrder("name", OrderType.Ascending);
            foreach (var e in _svc.RetrieveMultiple(ll).Entities)
                c.Locales.Add(new SettingCatalogs.Locale { Lcid = e.GetAttributeValue<int>("localeid"), Name = e.GetAttributeValue<string>("name"), Code = e.GetAttributeValue<string>("code") });

            var langs = (RetrieveProvisionedLanguagesResponse)_svc.Execute(new RetrieveProvisionedLanguagesRequest());
            foreach (var lcid in langs.RetrieveProvisionedLanguages.OrderBy(l => l)) c.Languages.Add(lcid);

            var cur = new QueryExpression("transactioncurrency") { ColumnSet = new ColumnSet("currencyname", "isocurrencycode", "currencysymbol") };
            cur.Criteria.AddCondition("statecode", ConditionOperator.Equal, 0);
            cur.AddOrder("currencyname", OrderType.Ascending);
            foreach (var e in _svc.RetrieveMultiple(cur).Entities)
                c.Currencies.Add(new SettingCatalogs.Record { Id = e.Id.ToString(), Name = e.GetAttributeValue<string>("currencyname"), Detail = $"{e.GetAttributeValue<string>("isocurrencycode")}|{e.GetAttributeValue<string>("currencysymbol")}" });

            var dash = new QueryExpression("systemform") { ColumnSet = new ColumnSet("formid", "name", "type") };
            dash.Criteria.AddCondition("type", ConditionOperator.In, DashboardType, InteractiveDashboardType);
            dash.AddOrder("name", OrderType.Ascending);
            foreach (var e in _svc.RetrieveMultiple(dash).Entities)
                c.Dashboards.Add(new SettingCatalogs.Record { Id = e.Id.ToString(), Name = e.GetAttributeValue<string>("name"), Detail = e.GetAttributeValue<OptionSetValue>("type")?.Value == InteractiveDashboardType ? "interactive" : null });

            var sol = new QueryExpression("solution") { ColumnSet = new ColumnSet("friendlyname", "uniquename") };
            sol.Criteria.AddCondition("ismanaged", ConditionOperator.Equal, false);
            sol.Criteria.AddCondition("isvisible", ConditionOperator.Equal, true);
            sol.AddOrder("friendlyname", OrderType.Ascending);
            foreach (var e in _svc.RetrieveMultiple(sol).Entities)
                c.Solutions.Add(new SettingCatalogs.Record { Id = e.Id.ToString(), Name = e.GetAttributeValue<string>("friendlyname"), Detail = e.GetAttributeValue<string>("uniquename") });

            return c;
        }
    }
}
