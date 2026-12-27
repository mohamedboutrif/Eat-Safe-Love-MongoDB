# Eat Safe, Love: Food Hygiene Analysis with MongoDB

An end-to-end MongoDB analytics project using food hygiene inspection data published by the UK Food Standards Agency (FSA). The project imports establishment records, cleans and standardizes nested fields, analyses inspection ratings and hygiene scores, and performs a geospatial search around central London.

## Project files

- [`eat_safe_love_analysis.mongodb.js`](eat_safe_love_analysis.mongodb.js) — MongoDB Playground script for data cleaning, indexes, and analysis queries.
- [`eat_safe_love_mongodb_project_report.pdf`](eat_safe_love_mongodb_project_report.pdf) — project methodology, findings, charts, and interpretation.
- `data/establishments.json` — source dataset used by the project. Put the JSON file in the repository's `data` folder.

Suggested repository layout:

```text
README.md
eat_safe_love_analysis.mongodb.js
eat_safe_love_mongodb_project_report.pdf
data/
└── establishments.json
```

## Dataset

The source JSON contains **39,779 documents** about food businesses, including their food hygiene rating or inspection status, business type, local authority, inspection date, component scores, and coordinates.

The project preserves the imported `establishments` collection and creates a standardized `establishments_clean` collection. The cleaning pipeline trims text, converts ratings and scores to numeric values where possible, normalizes rating status labels, validates coordinates, and parses inspection dates. It consolidates repeated FHRSIDs by keeping the record with the newest valid rating date. The cleaned collection therefore contains **39,717 establishments**, with **62 repeated-FHRSID rows collapsed**.

The FSA data catalogue lists the dataset under the Open Government Licence v3.0. Keep the source attribution when sharing the data: [Food Hygiene Ratings Scheme data](https://data.food.gov.uk/catalog/datasets/38dd8d6a-5ab1-4f50-b753-ab33288e3200).

## Tools

- MongoDB Community Server, running locally
- MongoDB Database Tools (`mongoimport`)
- Visual Studio Code with the MongoDB for VS Code extension

## Run the project

### 1. Import the source data

Place `establishments.json` in the repository's `data` folder. With the local MongoDB server running, run this command from the repository root:

```powershell
mongoimport --uri "mongodb://127.0.0.1:27017" --db uk_food --collection establishments --file "data/establishments.json" --jsonArray
```

This imports the JSON array into `uk_food.establishments`. The `mongoimport` command must be available in the terminal.

### 2. Run the analysis in VS Code

1. Connect the MongoDB for VS Code extension to `mongodb://127.0.0.1:27017`.
2. Open `eat_safe_love_analysis.mongodb.js` as a MongoDB Playground.
3. Run the full script.

The script rebuilds `uk_food.establishments_clean`, creates indexes for its analysis queries, and prints the results. It preserves the original `uk_food.establishments` collection. Re-running the script rebuilds the derived clean collection.

## Questions answered

1. How many documents are in the dataset, and what data-quality issues are present?
2. How many establishments have each numeric rating or text status?
3. What is the average numeric rating by business type, for types with at least 30 rated establishments?
4. How do average hygiene component scores vary by local authority, for authorities with at least 100 recorded scores?
5. What are the ten highest hygiene component scores, and which establishments received them?
6. What share of rated establishments have a rating of 5 in each local authority, for authorities with at least 100 rated establishments?
7. How many valid inspection dates fall in each year?
8. How many repeated FHRSID values occur in the source data?
9. Which rating-4-or-5 establishments are within 10 km of central London?

## Selected findings

- The cleaned collection contains **39,717 establishments** after consolidating 62 repeated FHRSID rows.
- It contains **35,586 numeric ratings** and **4,131 non-numeric statuses**. Statuses such as `Exempt`, `Pass`, and `AwaitingInspection` are kept separate from numeric ratings.
- Rating **5** is the most common numeric rating, with **26,550 establishments**.
- For business types with at least 30 rated establishments, schools/colleges/universities have the highest average rating (**4.90 / 5**), while takeaways/sandwich shops have the lowest (**4.29 / 5**).
- Thanet has the lowest average hygiene component score among local authorities with at least 100 recorded scores (**0.34**, across 1,178 establishments). Lower component scores indicate fewer hygiene concerns.
- Among the ten highest hygiene component score records, **seven have a score of 25** and **three have a score of 20**. The report summarizes these score counts; the script prints the establishment-level records.
- Hastings has the highest rating-5 share in the reported local-authority comparison (**90.9%**, among 693 rated establishments).
- Valid inspection dates in this dataset snapshot range from **2001 through 2022**. Dates before 2000 are excluded from year-based analysis because the source contains placeholder dates.
- The geospatial query searches within **10 km** of central London. The closest qualifying establishments in this dataset are about **8.9 km** away.

These findings describe this dataset snapshot. They do not show that business type or location causes a particular rating, and the inspection-year counts are not totals for all UK inspections.

## Data interpretation

`RatingValue` is the public food hygiene rating. `scores.Hygiene` is one inspection component score, so the two measures are analysed separately. Text statuses are not converted to numeric ratings. Date analysis excludes missing, invalid, and pre-2000 dates; geospatial analysis uses only valid longitude and latitude coordinates.

## Acknowledgements

Food hygiene rating data are published by the [UK Food Standards Agency](https://ratings.food.gov.uk/open-data). The MongoDB script, analysis, and report were prepared for an academic Big Data project.
