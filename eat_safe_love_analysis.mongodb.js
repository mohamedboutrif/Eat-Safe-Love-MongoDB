// Eat Safe, Love — MongoDB project (VS Code Playground)
// Source collection: uk_food.establishments (39,779 imported documents)
// This script preserves the source collection and rebuilds only establishments_clean.
// Analytical grain: one document per FHRSID; retain the record with the newest valid rating date.

use("uk_food");

const source = db.establishments;
const clean = db.establishments_clean;

// 1. Clean and standardize fields into a derived collection.
// Text values are trimmed, numeric strings are converted, and invalid conversions become null.
// Coordinates are stored as GeoJSON [longitude, latitude] only when they are in valid ranges.
source.aggregate([
  {
    $set: {
      BusinessNameClean: {
        $trim: {
          input: {
            $convert: {
              input: "$BusinessName",
              to: "string",
              onError: "",
              onNull: ""
            }
          }
        }
      },
      BusinessTypeClean: {
        $trim: {
          input: {
            $convert: {
              input: "$BusinessType",
              to: "string",
              onError: "",
              onNull: ""
            }
          }
        }
      },
      LocalAuthorityNameClean: {
        $trim: {
          input: {
            $convert: {
              input: "$LocalAuthorityName",
              to: "string",
              onError: "",
              onNull: ""
            }
          }
        }
      },
      RatingValueClean: {
        $let: {
          vars: {
            ratingText: {
              $trim: {
                input: {
                  $convert: {
                    input: "$RatingValue",
                    to: "string",
                    onError: "",
                    onNull: ""
                  }
                }
              }
            }
          },
          in: {
            $switch: {
              branches: [
                {
                  case: { $in: ["$$ratingText", ["Awaiting Inspection", "AwaitingInspection"]] },
                  then: "AwaitingInspection"
                }
              ],
              default: "$$ratingText"
            }
          }
        }
      },
      RatingNumber: {
        $convert: {
          input: "$RatingValue",
          to: "int",
          onError: null,
          onNull: null
        }
      },
      HygieneScore: {
        $convert: {
          input: "$scores.Hygiene",
          to: "int",
          onError: null,
          onNull: null
        }
      },
      StructuralScore: {
        $convert: {
          input: "$scores.Structural",
          to: "int",
          onError: null,
          onNull: null
        }
      },
      ManagementScore: {
        $convert: {
          input: "$scores.ConfidenceInManagement",
          to: "int",
          onError: null,
          onNull: null
        }
      },
      Longitude: {
        $convert: {
          input: "$geocode.longitude",
          to: "double",
          onError: null,
          onNull: null
        }
      },
      Latitude: {
        $convert: {
          input: "$geocode.latitude",
          to: "double",
          onError: null,
          onNull: null
        }
      },
      RatingDateParsed: {
        $let: {
          vars: {
            parsedDate: {
              $convert: {
                input: "$RatingDate",
                to: "date",
                onError: null,
                onNull: null
              }
            }
          },
          in: {
            // The source has placeholder years (1900/1901); exclude dates before 2000 from trend analysis.
            $cond: [
              { $gte: ["$$parsedDate", new Date("2000-01-01T00:00:00Z")] },
              "$$parsedDate",
              null
            ]
          }
        }
      }
    }
  },
  {
    $set: {
      HasNumericRating: { $ne: ["$RatingNumber", null] },
      HasValidCoordinates: {
        $and: [
          { $isNumber: "$Longitude" },
          { $isNumber: "$Latitude" },
          { $gte: ["$Longitude", -180] },
          { $lte: ["$Longitude", 180] },
          { $gte: ["$Latitude", -90] },
          { $lte: ["$Latitude", 90] }
        ]
      }
    }
  },
  {
    $set: {
      GeoPoint: {
        $cond: [
          "$HasValidCoordinates",
          {
            type: "Point",
            coordinates: ["$Longitude", "$Latitude"]
          },
          null
        ]
      }
    }
  },
  { $sort: { FHRSID: 1, RatingDateParsed: -1, _id: 1 } },
  {
    $group: {
      _id: {
        $cond: [
          { $ne: ["$FHRSID", null] },
          { fhrsId: "$FHRSID" },
          { sourceMongoId: "$_id" }
        ]
      },
      document: { $first: "$$ROOT" }
    }
  },
  { $replaceRoot: { newRoot: "$document" } },
  { $out: "establishments_clean" }
]);

// Recreate useful indexes on the derived collection.
clean.createIndex({ RatingNumber: 1 });
clean.createIndex({ BusinessTypeClean: 1, RatingNumber: -1 });
clean.createIndex({ LocalAuthorityNameClean: 1 });
clean.createIndex({ GeoPoint: "2dsphere" });

console.log("0) Source and cleaned counts (repeated FHRSID rows collapsed)");
console.log(JSON.stringify({
  sourceDocuments: source.countDocuments({}),
  cleanedEstablishments: clean.countDocuments({}),
  rowsCollapsed: source.countDocuments({}) - clean.countDocuments({})
}));

// 2. Dataset overview and data-quality counts.
console.log("1) Dataset overview and data quality");
clean.aggregate([
  {
    $group: {
      _id: null,
      totalDocuments: { $sum: 1 },
      blankBusinessNames: {
        $sum: { $cond: [{ $eq: ["$BusinessNameClean", ""] }, 1, 0] }
      },
      blankBusinessTypes: {
        $sum: { $cond: [{ $eq: ["$BusinessTypeClean", ""] }, 1, 0] }
      },
      blankRatingValues: {
        $sum: { $cond: [{ $eq: ["$RatingValueClean", ""] }, 1, 0] }
      },
      numericRatings: {
        $sum: { $cond: ["$HasNumericRating", 1, 0] }
      },
      nonNumericRatingStatuses: {
        $sum: { $cond: [{ $and: [{ $ne: ["$RatingValueClean", ""] }, { $eq: ["$HasNumericRating", false] }] }, 1, 0] }
      },
      validCoordinates: {
        $sum: { $cond: ["$HasValidCoordinates", 1, 0] }
      },
      missingHygieneScores: {
        $sum: { $cond: [{ $eq: ["$HygieneScore", null] }, 1, 0] }
      },
      invalidOrPre2000Dates: {
        $sum: { $cond: [{ $eq: ["$RatingDateParsed", null] }, 1, 0] }
      }
    }
  },
  { $project: { _id: 0 } }
]).toArray().forEach(doc => console.log(JSON.stringify(doc)));

// 3. All distinct rating labels. Text statuses are not numeric ratings.
console.log("2) Count by RatingValue label");
clean.aggregate([
  {
    $group: {
      _id: {
        $cond: [{ $eq: ["$RatingValueClean", ""] }, "(missing)", "$RatingValueClean"]
      },
      count: { $sum: 1 }
    }
  },
  { $sort: { count: -1, _id: 1 } }
]).toArray().forEach(doc => console.log(JSON.stringify(doc)));

// 4. Average numeric rating by establishment type. Only types with 30+ rated records are shown.
console.log("3) Average rating by business type (at least 30 rated records)");
clean.aggregate([
  {
    $match: {
      RatingNumber: { $gte: 0, $lte: 5 },
      BusinessTypeClean: { $ne: "" }
    }
  },
  {
    $group: {
      _id: "$BusinessTypeClean",
      ratedEstablishments: { $sum: 1 },
      averageRating: { $avg: "$RatingNumber" }
    }
  },
  { $match: { ratedEstablishments: { $gte: 30 } } },
  { $sort: { averageRating: -1, ratedEstablishments: -1 } },
  {
    $project: {
      _id: 0,
      businessType: "$_id",
      ratedEstablishments: 1,
      averageRating: { $round: ["$averageRating", 2] }
    }
  }
]).toArray().forEach(doc => console.log(JSON.stringify(doc)));

// 5. Average hygiene component score by local authority.
// This reports the source component score, not the public 0–5 rating.
console.log("4) Average hygiene component score by local authority (at least 100 records)");
clean.aggregate([
  {
    $match: {
      HygieneScore: { $ne: null },
      LocalAuthorityNameClean: { $ne: "" }
    }
  },
  {
    $group: {
      _id: "$LocalAuthorityNameClean",
      establishments: { $sum: 1 },
      averageHygieneScore: { $avg: "$HygieneScore" }
    }
  },
  { $match: { establishments: { $gte: 100 } } },
  { $sort: { averageHygieneScore: 1 } },
  { $limit: 15 },
  {
    $project: {
      _id: 0,
      localAuthority: "$_id",
      establishments: 1,
      averageHygieneScore: { $round: ["$averageHygieneScore", 2] }
    }
  }
]).toArray().forEach(doc => console.log(JSON.stringify(doc)));

// 6. Highest hygiene component scores, to inspect potential high-risk records.
console.log("5) Ten highest hygiene component scores");
clean.find(
  { HygieneScore: { $ne: null } },
  {
    _id: 0,
    FHRSID: 1,
    BusinessNameClean: 1,
    BusinessTypeClean: 1,
    LocalAuthorityNameClean: 1,
    RatingValueClean: 1,
    HygieneScore: 1
  }
).sort({ HygieneScore: -1 }).limit(10).toArray().forEach(doc => console.log(JSON.stringify(doc)));

// 7. Percentage of numeric rating-5 establishments in each local authority.
console.log("6) Share of rating-5 establishments by local authority (at least 100 rated records)");
clean.aggregate([
  { $match: { RatingNumber: { $gte: 0, $lte: 5 }, LocalAuthorityNameClean: { $ne: "" } } },
  {
    $group: {
      _id: "$LocalAuthorityNameClean",
      ratedEstablishments: { $sum: 1 },
      rating5Count: { $sum: { $cond: [{ $eq: ["$RatingNumber", 5] }, 1, 0] } }
    }
  },
  { $match: { ratedEstablishments: { $gte: 100 } } },
  {
    $set: {
      rating5Percent: {
        $round: [{ $multiply: [{ $divide: ["$rating5Count", "$ratedEstablishments"] }, 100] }, 2]
      }
    }
  },
  { $sort: { rating5Percent: -1 } },
  { $limit: 15 },
  {
    $project: {
      _id: 0,
      localAuthority: "$_id",
      ratedEstablishments: 1,
      rating5Count: 1,
      rating5Percent: 1
    }
  }
]).toArray().forEach(doc => console.log(JSON.stringify(doc)));

// 8. Inspection counts by year.
console.log("7) Number of inspections by year");
clean.aggregate([
  { $match: { RatingDateParsed: { $ne: null } } },
  {
    $group: {
      _id: { $year: "$RatingDateParsed" },
      inspections: { $sum: 1 }
    }
  },
  { $sort: { _id: 1 } },
  { $project: { _id: 0, year: "$_id", inspections: 1 } }
]).toArray().forEach(doc => console.log(JSON.stringify(doc)));

// 9. Duplicate source IDs (FHRSID).
console.log("8) Duplicate FHRSID values");
clean.aggregate([
  { $group: { _id: "$FHRSID", copies: { $sum: 1 } } },
  { $match: { copies: { $gt: 1 } } },
  { $count: "duplicateIds" }
]).toArray().forEach(doc => console.log(JSON.stringify(doc)));

// 10. Nearby well-rated establishments within 10 km of central London.
// GeoJSON coordinates are [longitude, latitude].
console.log("9) Rating 4+ establishments within 10 km of central London");
clean.aggregate([
  {
    $geoNear: {
      near: { type: "Point", coordinates: [-0.1276, 51.5072] },
      key: "GeoPoint",
      distanceField: "distanceMeters",
      maxDistance: 10000,
      spherical: true,
      query: { RatingNumber: { $gte: 4, $lte: 5 } }
    }
  },
  {
    $project: {
      _id: 0,
      businessName: "$BusinessNameClean",
      businessType: "$BusinessTypeClean",
      localAuthority: "$LocalAuthorityNameClean",
      rating: "$RatingNumber",
      distanceKm: { $round: [{ $divide: ["$distanceMeters", 1000] }, 2] }
    }
  },
  { $limit: 10 }
]).toArray().forEach(doc => console.log(JSON.stringify(doc)));

console.log("Finished. Source collection establishments was preserved; see establishments_clean for standardized fields.");
({
  sourceDocuments: source.countDocuments({}),
  cleanedDocuments: clean.countDocuments({})
});
