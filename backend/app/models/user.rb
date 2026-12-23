# An account that signs in with email and password. Owns its characters and
# sessions and one private homebrew source.
class User < ApplicationRecord
  has_secure_password

  validates :email, uniqueness: { case_sensitive: false }, presence: true

  has_many :characters, dependent: :destroy
  has_many :sessions, dependent: :destroy
  has_many :character_drafts, dependent: :destroy

  has_one :homebrew_source, -> { where(source_type: "homebrew") },
    class_name: "ContentSource", foreign_key: :owner_user_id, inverse_of: :owner_user

  after_create :provision_homebrew_source

  private

  def provision_homebrew_source
    create_homebrew_source!(name: "Homebrew")
  end
end
