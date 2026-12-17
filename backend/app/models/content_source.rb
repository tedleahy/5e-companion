# A catalog collection with a stable reference key and shared ownership and visibility.
class ContentSource < ApplicationRecord
  belongs_to :owner_user, class_name: 'User', optional: true

  validates :name, presence: true
end
