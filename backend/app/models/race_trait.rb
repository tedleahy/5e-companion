# An automatically granted racial trait and its position in that race's list.
class RaceTrait < ApplicationRecord
  belongs_to :race
  belongs_to :trait
end
