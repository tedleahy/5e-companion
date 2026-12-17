# A class or subclass feature, optionally offered as a choice by another feature.
class Feature < ApplicationRecord
  include CatalogRecord

  belongs_to :catalog_class, foreign_key: :class_id, inverse_of: :features, optional: true
  belongs_to :subclass, optional: true
  belongs_to :parent_feature, class_name: "Feature", optional: true
end
