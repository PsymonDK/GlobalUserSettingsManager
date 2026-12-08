using System;
using System.Collections.Generic;
using System.Linq;

namespace DefaultUserSettings.Plugins.Enforcement
{
    /// <summary>
    /// Tells rollout writes to usersettings apart from user and admin edits (decision 43).
    /// A rollout write is a child operation of a jhrb_rolloutjob operation (the async RolloutJobPlugin) or of the
    /// jhrb_ApplyDefaults Custom API (inline user scope). The platform builds the parent context chain, so a caller cannot
    /// fake it. The request "tag" parameter and shared variables are not trusted: a caller can set the tag on any request.
    /// </summary>
    public static class RolloutOrigin
    {
        public static bool IsRolloutWrite(IEnumerable<(string MessageName, string PrimaryEntityName)> ancestors) =>
            ancestors.Any(a => string.Equals(a.PrimaryEntityName, Names.Job.Entity, StringComparison.OrdinalIgnoreCase)
                || string.Equals(a.MessageName, Names.ApplyDefaultsMessage, StringComparison.OrdinalIgnoreCase));
    }
}
