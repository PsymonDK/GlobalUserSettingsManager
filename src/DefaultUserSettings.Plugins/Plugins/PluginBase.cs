using System;
using System.Collections.Generic;
using System.ServiceModel;
using DefaultUserSettings.Plugins.Enforcement;
using Microsoft.Xrm.Sdk;

namespace DefaultUserSettings.Plugins.Plugins
{
    public sealed class LocalContext
    {
        public LocalContext(IServiceProvider sp)
        {
            Context = (IPluginExecutionContext)sp.GetService(typeof(IPluginExecutionContext));
            Trace = (ITracingService)sp.GetService(typeof(ITracingService));
            var factory = (IOrganizationServiceFactory)sp.GetService(typeof(IOrganizationServiceFactory));
            SystemService = factory.CreateOrganizationService(null);
        }

        public IPluginExecutionContext Context { get; }
        public ITracingService Trace { get; }
        /// <summary>SYSTEM context (SPIKE C): can read config and write any user's usersettings.</summary>
        public IOrganizationService SystemService { get; }

        public Entity Target => Context.InputParameters.Contains("Target") ? Context.InputParameters["Target"] as Entity : null;

        public Entity PreImage(string name = "PreImage") =>
            Context.PreEntityImages.Contains(name) ? Context.PreEntityImages[name] : null;

        /// <summary>
        /// True when this operation runs inside a rollout (a jhrb_rolloutjob or jhrb_ApplyDefaults parent operation).
        /// Only parent contexts count: the current request is the caller's own and proves nothing.
        /// </summary>
        public bool IsRollout() => RolloutOrigin.IsRolloutWrite(Ancestors());

        private IEnumerable<(string, string)> Ancestors()
        {
            for (var c = Context.ParentContext; c != null; c = c.ParentContext)
                yield return (c.MessageName, c.PrimaryEntityName);
        }
    }

    public abstract class PluginBase : IPlugin
    {
        public void Execute(IServiceProvider serviceProvider)
        {
            var local = new LocalContext(serviceProvider);
            try
            {
                Execute(local);
            }
            catch (InvalidPluginExecutionException)
            {
                throw;
            }
            catch (FaultException<OrganizationServiceFault> ex)
            {
                local.Trace.Trace("Dataverse fault: {0}", ex);
                throw new InvalidPluginExecutionException($"{GetType().Name}: {ex.Detail?.Message ?? ex.Message}", ex);
            }
            catch (Exception ex)
            {
                local.Trace.Trace("Unexpected error: {0}", ex);
                throw new InvalidPluginExecutionException($"{GetType().Name}: {ex.Message}", ex);
            }
        }

        protected abstract void Execute(LocalContext local);
    }
}
