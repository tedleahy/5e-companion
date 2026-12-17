# Shared identity and rules payload for independently addressable catalog records.
module CatalogRecord
  extend ActiveSupport::Concern

  included do
    belongs_to :content_source

    scope :active, -> { where(retired_at: nil) }

    before_validation :assign_homebrew_key, on: :create
    validates :name, :external_key, presence: true
    validate :validate_rules_object
  end

  private

  def assign_homebrew_key
    self.external_key = SecureRandom.uuid if external_key.nil? && content_source&.source_type == "homebrew"
  end

  def validate_rules_object
    errors.add(:data, "must be an object") unless data.is_a?(Hash)
  end
end
