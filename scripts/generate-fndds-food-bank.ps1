param([string]$OutputPath = (Join-Path $PSScriptRoot '..\content\collector\v2\foods-fndds-open.json'))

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

function Add-Fact([hashtable]$Facts, [string]$Trait, [string]$Name, [string]$Category, [string]$Source) {
  if (-not $Facts.ContainsKey($Trait)) {
    $Facts[$Trait] = @{ text = "USDA FoodData Central classifies $Name in the $Category category."; source = $Source }
  }
}

$records = [Collections.Generic.List[object]]::new()
$seen = [Collections.Generic.HashSet[string]]::new([StringComparer]::Ordinal)
foreach ($food in $download.SurveyFoods) {
  $name = ([string]$food.description).Trim()
  if (-not $name) { continue }
  $normalized = Normalize-Label $name
  if (-not $normalized -or -not $seen.Add($normalized)) { continue }
  $category = ([string]$food.wweiaFoodCategory.wweiaFoodCategoryDescription).Trim()
  $categoryLower = $category.ToLowerInvariant()
  $id = [string]$food.fdcId
  $source = "https://fdc.nal.usda.gov/fdc-app.html#/food-details/$id/nutrients"
  $facts = @{}

  if ($categoryLower -match 'fruit|apple|banana|citrus|berry|melon|grape|dried fruit') {
    Add-Fact $facts 'fruit' $name $category $source
    Add-Fact $facts 'plant-based' $name $category $source
  }
  if ($categoryLower -match 'vegetable|potato|tomato|leafy|onion|carrot|legume|bean|pea') {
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

  $records.Add(@{
    id = "fdc-$id"; canonical = $name; aliases = @(); facts = $facts
    dataSource = 'USDA FoodData Central FNDDS 2021-2023 (October 2024 snapshot)'
    dataCategory = $category
  })
}

$output = @{ source = $url; license = 'USDA public-domain data'; generatedAt = '2026-12-25'; answers = $records }
$resolvedPath = [IO.Path]::GetFullPath($OutputPath)
[IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($resolvedPath)) | Out-Null
$json = ConvertTo-Json -InputObject $output -Depth 8
[IO.File]::WriteAllText($resolvedPath, $json, [Text.UTF8Encoding]::new($false))
Write-Output "Wrote $($records.Count) unique FNDDS answer records to $resolvedPath"
