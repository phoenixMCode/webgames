param(
  [string]$OutputPath = (Join-Path $PSScriptRoot '..\content\collector\v2\foods-fndds-open.json'),
  [string]$ManualFoodsPath = (Join-Path $PSScriptRoot '..\content\collector\v2\topics\foods.json'),
  [string]$CurationPath = (Join-Path $PSScriptRoot '..\content\collector\v2\food-curation.json')
)

Add-Type -AssemblyName System.IO.Compression
$url = 'https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_survey_food_json_2024-10-31.zip'
$client = New-Object System.Net.WebClient
$client.Headers.Add('User-Agent', 'DailyPuzzleHub/1.0 (offline data snapshot generation)')
$bytes = $client.DownloadData($url)
$memory = New-Object IO.MemoryStream(,$bytes)
$archive = New-Object IO.Compression.ZipArchive($memory, [IO.Compression.ZipArchiveMode]::Read)
$entry = $archive.Entries | Where-Object { $_.Name -eq 'surveyDownload.json' } | Select-Object -First 1
if (-not $entry) { throw 'The USDA FNDDS archive did not contain surveyDownload.json.' }
$reader = New-Object IO.StreamReader($entry.Open())
$download = ConvertFrom-Json $reader.ReadToEnd()

function Normalize-Label([string]$Value) {
  $decomposed = $Value.Normalize([Text.NormalizationForm]::FormD)
  $plain = [regex]::Replace($decomposed, '\p{Mn}', '')
  return [regex]::Replace($plain.ToLowerInvariant(), '[^\p{L}\p{N}]+', ' ').Trim()
}

function Add-Owner([hashtable]$Owners, [string]$Name, [string]$Id) {
  $key = Normalize-Label $Name
  if (-not $key) { return }
  if (-not $Owners.ContainsKey($key)) { $Owners[$key] = [Collections.Generic.HashSet[string]]::new([StringComparer]::Ordinal) }
  [void]$Owners[$key].Add($Id)
}

function Get-CommonPlural([string]$Name) {
  $normalized = Normalize-Label $Name
  if ($normalized -match '([^ ]+)$') {
    $word = $Matches[1]
    if ($word.Length -gt 1 -and $word.EndsWith('y') -and $word[-2] -notmatch '[aeiou]') { return ($normalized.Substring(0, $normalized.Length - 1) + 'ies') }
    if ($word -match '(s|x|z|ch|sh)$') { return ($normalized + 'es') }
    return ($normalized + 's')
  }
  return ''
}

$curationData = ConvertFrom-Json ([IO.File]::ReadAllText([IO.Path]::GetFullPath($CurationPath)))
$curationByFdcId = @{}
$intentionalAmbiguousNames = [Collections.Generic.HashSet[string]]::new([StringComparer]::Ordinal)
foreach ($property in $curationData.records.PSObject.Properties) {
  $curationByFdcId[$property.Name] = $property.Value
  foreach ($alias in $property.Value.ambiguousAliases) { [void]$intentionalAmbiguousNames.Add((Normalize-Label ([string]$alias))) }
}
$manualTopic = ConvertFrom-Json ([IO.File]::ReadAllText([IO.Path]::GetFullPath($ManualFoodsPath)))
$manualNames = @{}
foreach ($manualAnswer in $manualTopic.answers) {
  Add-Owner $manualNames ([string]$manualAnswer.canonical) ([string]$manualAnswer.id)
  foreach ($alias in $manualAnswer.aliases) { Add-Owner $manualNames ([string]$alias) ([string]$manualAnswer.id) }
}

function Add-Fact([Collections.IDictionary]$Facts, [string]$Trait, [string]$Name, [string]$Category, [string]$Source) {
  if (-not $Facts.Contains($Trait)) {
    $Facts[$Trait] = @{ text = "USDA FoodData Central classifies $Name in the $Category category."; source = $Source }
  }
}

$records = [Collections.Generic.List[object]]::new()
$seen = [Collections.Generic.HashSet[string]]::new([StringComparer]::Ordinal)
foreach ($food in $download.SurveyFoods) {
  $sourceName = ([string]$food.description).Trim()
  if (-not $sourceName) { continue }
  $normalized = Normalize-Label $sourceName
  if (-not $normalized -or -not $seen.Add($normalized)) { continue }
  $category = ([string]$food.wweiaFoodCategory.wweiaFoodCategoryDescription).Trim()
  $categoryLower = $category.ToLowerInvariant()
  $id = [string]$food.fdcId
  $curation = $curationByFdcId[$id]
  $name = if ($curation -and $curation.canonical) { [string]$curation.canonical } else { $sourceName }
  if ($curation -and $manualNames.ContainsKey((Normalize-Label $name))) {
    throw "Curated canonical '$name' collides with a manual food answer; resolve it in food-curation.json."
  }
  $source = "https://fdc.nal.usda.gov/fdc-app.html#/food-details/$id/nutrients"
  $facts = [ordered]@{}

  if ($categoryLower -match '\b(fruit|fruits|apple|apples|banana|bananas|citrus|berry|berries|melon|melons|grape|grapes|pear|pears|peach|peaches|nectarine|nectarines|mango|mangoes|mangos|papaya|pineapple|strawberry|strawberries|blueberry|blueberries)\b') {
    Add-Fact $facts 'fruit' $name $category $source
    Add-Fact $facts 'plant-based' $name $category $source
  }
  if ($categoryLower -match '\b(vegetable|vegetables|potato|potatoes|tomato|tomatoes|leafy|onion|onions|carrot|carrots|legume|legumes|bean|beans|pea|peas|broccoli|spinach|corn|cucumber|cucumbers|avocado|avocados)\b') {
    Add-Fact $facts 'vegetable' $name $category $source
    Add-Fact $facts 'plant-based' $name $category $source
  }
  if ($categoryLower -match 'grain|cereal|bread|pasta|rice|tortilla|cracker|flour') {
    Add-Fact $facts 'grain' $name $category $source
    if ($categoryLower -match 'bread|baked|cracker|pastry|muffin|cake|pie') { Add-Fact $facts 'baked' $name $category $source }
  }
  if ($categoryLower -match 'milk|cheese|yogurt|dairy|cream|ice cream' -and $categoryLower -notmatch '^human milk$') { Add-Fact $facts 'dairy' $name $category $source }
  if ($categoryLower -match 'beverage|drink|coffee|tea|juice|soft drink|water') { Add-Fact $facts 'beverage' $name $category $source }
  if ($categoryLower -match 'sweet|dessert|candy|sugar|chocolate|cake|cookie|pastry|pie') { Add-Fact $facts 'sweet' $name $category $source }
  if ($categoryLower -match 'meat|poultry|fish|seafood|soup|sauce|savory') { Add-Fact $facts 'savory' $name $category $source }

  $aliases = [Collections.Generic.List[string]]::new()
  if ($curation) {
    foreach ($alias in $curation.aliases) { if ($alias) { $aliases.Add([string]$alias) } }
    foreach ($alias in $curation.ambiguousAliases) { if ($alias) { $aliases.Add([string]$alias) } }
    if ((Normalize-Label $sourceName) -ne (Normalize-Label $name)) { $aliases.Add($sourceName) }
    if ($curation.plural) { $aliases.Add((Get-CommonPlural $name)) }
  }
  $record = [ordered]@{
    id = "fdc-$id"; canonical = $name; aliases = @($aliases | Where-Object { $_ } | Select-Object -Unique); facts = $facts
    dataSource = 'USDA FoodData Central FNDDS 2021-2023 (October 2024 snapshot)'
    dataCategory = $category
  }
  if ($curation -and $curation.editorialRarity) { $record.editorialRarity = [string]$curation.editorialRarity }
  $records.Add($record)
}

# Preserve hand-curated food IDs when FNDDS repeats one of their exact names.
$records = [Collections.Generic.List[object]]::new(@($records | Where-Object { -not $manualNames.ContainsKey((Normalize-Label ([string]$_.canonical))) }))
$allNames = @{}
foreach ($manualAnswer in $manualTopic.answers) {
  Add-Owner $allNames ([string]$manualAnswer.canonical) ([string]$manualAnswer.id)
  foreach ($alias in $manualAnswer.aliases) { Add-Owner $allNames ([string]$alias) ([string]$manualAnswer.id) }
}
foreach ($record in $records) {
  $id = [string]$record.id
  Add-Owner $allNames ([string]$record.canonical) $id
  foreach ($alias in $record.aliases) { Add-Owner $allNames ([string]$alias) $id }
}
foreach ($record in $records) {
  $id = [string]$record.id
  $canonicalKey = Normalize-Label ([string]$record.canonical)
  $record.aliases = @($record.aliases | Where-Object {
    $key = Normalize-Label ([string]$_)
    $allNames.ContainsKey($key) -and $allNames[$key].Contains($id) -and ($allNames[$key].Count -eq 1 -or $intentionalAmbiguousNames.Contains($key)) -and $key -ne $canonicalKey
  })
}

$output = [ordered]@{ license = 'USDA public-domain data'; answers = $records; generatedAt = '2026-12-25'; source = $url }
$resolvedPath = [IO.Path]::GetFullPath($OutputPath)
[IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($resolvedPath)) | Out-Null
$json = ConvertTo-Json -InputObject $output -Depth 8
[IO.File]::WriteAllText($resolvedPath, $json, [Text.UTF8Encoding]::new($false))
Write-Output "Wrote $($records.Count) unique FNDDS answer records to $resolvedPath"
