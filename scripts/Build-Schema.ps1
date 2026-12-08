# Single source of truth: schema/managed-settings.json + schema/usersettings-metadata.json
# Produces:
#   schema/settings.json                                   (Deploy-Schema.ps1; bundled into the code app and generative pages)
#   src/DefaultUserSettings.Plugins/Registry/SettingsRegistry.g.cs
# Adding a setting = one entry in managed-settings.json, then re-run this script and Deploy-Schema.ps1.
# Entry: attribute, label, group (required); editor, unit, freeform, options, help (optional, UI only: never in the registry).
param([string]$Root = "$PSScriptRoot\..")
$ErrorActionPreference = 'Stop'
$meta = Get-Content "$Root\schema\usersettings-metadata.json" -Raw | ConvertFrom-Json
# Windows PowerShell 5.1 emits a JSON array as one object; ForEach-Object unrolls it.
$rows = @(Get-Content "$Root\schema\managed-settings.json" -Raw -Encoding utf8 | ConvertFrom-Json | ForEach-Object { $_ })

# Lookups to tables that a custom lookup column cannot target are stored as GUID text.
$lookupAsText = @{ preferredsolution = 'solution' }

# Editor -> the setting kinds it works on.
$editorKinds = @{
  timezone = 'Integer'; locale = 'Integer'; language = 'Integer'; duration = 'Integer'
  currency = 'Lookup'; dashboard = 'GuidText'; solution = 'LookupText'
  time = 'String'; 'pattern:date' = 'String'; 'pattern:time' = 'String'
}
$units = @{ duration = @('min', 'h') }
$known = 'attribute', 'label', 'group', 'editor', 'unit', 'freeform', 'options', 'help'

$seen = @{}
$settings = foreach ($r in $rows) {
  $at = $r.attribute
  if (-not $at -or -not $r.label -or -not $r.group) { throw "Every entry needs attribute, label and group: $($r | ConvertTo-Json -Compress)" }
  if ($seen.ContainsKey($at)) { throw "$at is listed twice" }
  $seen[$at] = $true
  $extra = @($r.PSObject.Properties.Name | Where-Object { $known -notcontains $_ })
  if ($extra.Count) { throw "${at}: unknown field(s) $($extra -join ', ')" }
  $a = $meta.$at
  if (-not $a) { throw "Attribute $at not in usersettings metadata" }
  $s = [ordered]@{
    attribute = $at; label = $r.label; group = $r.group
    valueColumn = "jhrb_$at"; modeColumn = "jhrb_${at}_mode"
  }
  switch ($a.type) {
    'Integer' { $s.kind = 'Integer'; $s.min = $a.min; $s.max = $a.max }
    'String'  { $s.kind = 'String'; $s.maxLength = [int]$a.maxLength }
    'Boolean' { $s.kind = 'Boolean' }
    'Picklist' { $s.kind = 'Choice'; $s.options = $a.options }
    'Uniqueidentifier' { $s.kind = 'GuidText'; $s.maxLength = 36 }
    'Lookup' {
      if ($lookupAsText.ContainsKey($at)) { $s.kind = 'LookupText'; $s.target = $lookupAsText[$at]; $s.maxLength = 36 }
      else { $s.kind = 'Lookup'; $s.target = $a.targets[0] }
    }
    default { throw "Unsupported type $($a.type) for $at" }
  }

  if ($r.editor) {
    if (-not $editorKinds.ContainsKey($r.editor)) { throw "${at}: unknown editor '$($r.editor)'" }
    if ($editorKinds[$r.editor] -ne $s.kind) { throw "${at}: editor '$($r.editor)' needs a $($editorKinds[$r.editor]) setting, this one is $($s.kind)" }
    $s.editor = $r.editor
  }
  if ($r.unit) {
    if (-not $units.ContainsKey([string]$r.editor) -or $units[$r.editor] -notcontains $r.unit) { throw "${at}: unit '$($r.unit)' does not fit editor '$($r.editor)'" }
    $s.unit = $r.unit
  } elseif ($units.ContainsKey([string]$r.editor)) { throw "${at}: editor '$($r.editor)' needs a unit ($($units[$r.editor] -join ', '))" }
  if ($null -ne $r.options) {
    if ($s.kind -eq 'Choice') { throw "${at}: a choice column takes its options from metadata; remove 'options'" }
    if ($s.kind -ne 'Integer' -and $s.kind -ne 'String') { throw "${at}: options only fit Integer and String settings, this one is $($s.kind)" }
    if ($r.editor -and $r.editor -notlike 'pattern:*') { throw "${at}: editor '$($r.editor)' brings its own values; remove 'options'" }
    $values = @{}
    foreach ($o in @($r.options)) {
      if ($null -eq $o.value -or -not $o.label) { throw "${at}: every option needs value and label" }
      if ($s.kind -eq 'Integer') {
        if ($o.value -isnot [int] -and $o.value -isnot [long]) { throw "${at}: option value '$($o.value)' must be a whole number" }
        if (($null -ne $s.min -and $o.value -lt $s.min) -or ($null -ne $s.max -and $o.value -gt $s.max)) { throw "${at}: option value $($o.value) is outside $($s.min)..$($s.max)" }
      } else {
        if ($o.value -isnot [string]) { throw "${at}: option value '$($o.value)' must be a string" }
        if ($o.value.Length -gt $s.maxLength) { throw "${at}: option value '$($o.value)' is longer than $($s.maxLength)" }
      }
      if ($values.ContainsKey([string]$o.value)) { throw "${at}: option value '$($o.value)' is listed twice" }
      $values[[string]$o.value] = $true
    }
    $s.options = [object[]]@($r.options | ForEach-Object { [ordered]@{ value = $_.value; label = $_.label } })
  }
  if ($null -ne $r.freeform) {
    if ($r.freeform -isnot [bool]) { throw "${at}: freeform must be true or false" }
    if ($null -eq $r.options -and $r.freeform) { throw "${at}: freeform needs options to suggest" }
    $s.freeform = $r.freeform
  }
  if ($r.help) { $s.help = $r.help }
  [pscustomobject]$s
}
$settings | ConvertTo-Json -Depth 6 | Set-Content "$Root\schema\settings.json" -Encoding utf8

$lines = foreach ($s in $settings) {
  $target = if ($s.target) { "`"$($s.target)`"" } else { 'null' }
  "            new SettingDefinition(`"$($s.attribute)`", `"$($s.valueColumn)`", `"$($s.modeColumn)`", SettingKind.$($s.kind), $target, `"$($s.label)`"),"
}
$cs = @"
// <auto-generated>
// Generated by scripts/Build-Schema.ps1 from schema/managed-settings.json. Do not edit by hand.
// </auto-generated>
using System.Collections.Generic;

namespace DefaultUserSettings.Plugins.Registry
{
    public static partial class SettingsRegistry
    {
        private static readonly IReadOnlyList<SettingDefinition> _all = new List<SettingDefinition>
        {
$($lines -join "`r`n")
        };
    }
}
"@
$dir = "$Root\src\DefaultUserSettings.Plugins\Registry"
New-Item -ItemType Directory -Force $dir | Out-Null
Set-Content "$dir\SettingsRegistry.g.cs" $cs -Encoding utf8
"settings: $(@($settings).Count)"; $settings | Group-Object kind | % { "  $($_.Name): $($_.Count)" }
