# An automatically granted subrace trait and its position in that subrace's list.
class SubraceTrait < ApplicationRecord
  belongs_to :subrace
  belongs_to :trait
end
