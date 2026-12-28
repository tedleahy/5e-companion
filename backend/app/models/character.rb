# A confirmed player character: identity, token ink color, ancestry, and hit
# points. Unfinished creation and level-up flows live in CharacterDraft, never
# here. Owns the rows that make up the sheet.
class Character < ApplicationRecord
  include CharacterPayloads

  belongs_to :user
  belongs_to :race, optional: true
  belongs_to :subrace, optional: true

  has_many :character_proficiencies, dependent: :destroy
  has_many :character_languages, dependent: :destroy
  has_many :character_classes, dependent: :destroy
  has_many :character_resources, dependent: :destroy
  has_many :character_spells, dependent: :destroy
  has_many :character_items, dependent: :delete_all
  has_many :character_actions, dependent: :destroy
  has_many :character_features, dependent: :destroy
  has_many :character_effects, dependent: :destroy
  has_one :character_draft, dependent: :destroy

  validates :name, :rules_version, presence: true
  validates :token_ink, format: { with: /\A#[0-9a-f]{6}\z/i }
  validates :maximum_hit_points, :current_hit_points,
    numericality: { only_integer: true, greater_than_or_equal_to: 0 }, allow_nil: true
  validates :temporary_hit_points, :lock_version,
    numericality: { only_integer: true, greater_than_or_equal_to: 0 }

  validates_character_payload(:profile) { |value| CharacterPayloads.object?(value, CharacterPayloads::PROFILE_FIELDS) }
  validates_character_payload(:overrides, &CharacterPayloads.method(:overrides?))

  scope :named, ->(query) {
    where("characters.name ILIKE ?", "%#{sanitize_sql_like(query)}%")
  }

  # Loads what CharacterSheet reads through other tables, so its queries don't grow with the sheet.
  scope :with_sheet_rows, -> {
    class_rules = { catalog_class: :content_source }
    preload(
      character_proficiencies: :proficiency,
      character_classes: [ :subclass, class_rules ],
      character_resources: { character_class: class_rules },
      character_features: { feature: [ :content_source, :subclass ], trait: :content_source },
      character_items: { equipment: :content_source },
      character_spells: { spell: :content_source, character_class: class_rules },
      character_effects: { condition: :content_source },
    )
  }

  def total_level
    character_classes.sum(&:level)
  end

  def effective_armor_class
    overrides["armor_class"] || SheetCombatStats.new(CharacterSheet.new(self)).armor_class[:value]
  end
end
