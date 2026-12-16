# Application schemas for the character-owned JSONB columns in docs/data-model.md.
module CharacterPayloads
  extend ActiveSupport::Concern
  ABILITIES = %w[str dex con int wis cha].freeze
  RANKS = %w[half proficient expertise].freeze

  SOURCE_KEY = /\A[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\z/i
  PROFILE_FIELDS = %w[age height appearance personality_traits ideals bonds flaws allies enemies].index_with(String).freeze

  class_methods do
    # @param attribute [Symbol] - The JSONB column to validate.
    # @param schema [Proc] - A predicate over the assigned payload, returning true for valid data.
    def validates_character_payload(attribute, &schema)
      validate do
        errors.add(attribute, "has an invalid shape or value") unless schema.call(public_send(attribute))
      end
    end

    # @param contribution [Hash] - The optional table-specific contribution key and its matcher.
    def validates_character_origins(**contribution)
      validates_character_payload(:origins) { |value| CharacterPayloads.origins?(value, contribution.stringify_keys) }
    end
  end

  # @param payload [Object] - The incoming JSON object, which may have symbol keys before saving.
  # @param fields [Hash] - Optional fields and their matchers. A field without a matcher is rejected.
  def self.object?(payload, fields)
    payload.is_a?(Hash) && payload.all? do |key, value|
      matcher = fields[key.to_s]
      matcher && matcher === value
    end
  end

  # Checks descriptive JSON metadata, whose nested keys are open-ended.
  def self.null_free?(value)
    case value
    when Hash then value.values.all? { |entry| null_free?(entry) }
    when Array then value.all? { |entry| null_free?(entry) }
    else !value.nil?
    end
  end

  def self.overrides?(payload)
    object?(payload, "armor_class" => Integer, "speed" => ->(speed) { object?(speed, "walk" => Integer) })
  end

  # @param payload [Object] - A saved catalog identity and optional display name.
  # @param content_type [String, Class] - An exact type when the field requires one, or String for any type.
  def self.catalog_reference?(payload, content_type: String)
    object?(payload, "content_type" => content_type, "source_key" => SOURCE_KEY,
      "external_key" => String, "name" => String) &&
      payload.stringify_keys.values_at("content_type", "source_key", "external_key").all?(&:present?)
  end

  # @param payload [Object] - The provenance entries for one owned row.
  # @param contribution [Hash] - The allowed contribution field and matcher, if any.
  def self.origins?(payload, contribution)
    return false unless payload.is_a?(Array)

    fields = {
      "grant_key" => String, "kind" => String, "source" => method(:catalog_reference?),
      "level" => method(:positive_integer?),
    }
    if contribution.any?
      fields["contribution"] = ->(value) { object?(value, contribution) && value.size == 1 }
    end

    keys = payload.map do |origin|
      return false unless object?(origin, fields)

      grant_key, kind, source = origin.stringify_keys.values_at("grant_key", "kind", "source")
      return false unless grant_key.present? && kind.present? && (kind == "manual" || source)

      grant_key
    end
    keys.uniq == keys
  end

  def self.positive_integer?(value)
    value.is_a?(Integer) && value.positive?
  end

  def self.feature_state?(payload)
    object?(payload, "known_forms" => ->(forms) {
      forms.is_a?(Array) && forms.all? { |reference| catalog_reference?(reference, content_type: "monster") }
    })
  end

  def self.effect_state?(payload)
    return false unless payload.is_a?(Hash)
    return true if payload.empty?

    if payload.stringify_keys.key?("level")
      return object?(payload, "level" => ->(level) { level.is_a?(Integer) && (1..6).cover?(level) })
    end

    # A form's identity and both HP values travel together; its overrides are optional.
    fields = {
      "form_monster" => ->(reference) { catalog_reference?(reference, content_type: "monster") },
      "current_form_hit_points" => method(:nonnegative_integer?),
      "maximum_form_hit_points" => method(:nonnegative_integer?),
      "overrides" => method(:overrides?),
    }
    object?(payload, fields) &&
      payload.stringify_keys.values_at("form_monster", "current_form_hit_points", "maximum_form_hit_points").none?(&:nil?)
  end

  def self.string_set?(values)
    values.is_a?(Array) && values.all?(String) && values.uniq == values
  end

  def self.nonnegative_integer?(value)
    value.is_a?(Integer) && value >= 0
  end
end
