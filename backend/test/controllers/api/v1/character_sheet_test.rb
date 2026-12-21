require "test_helper"

class Api::V1::CharacterSheetTest < ActionDispatch::IntegrationTest
  teardown { Current.reset }

  test "requires bearer authentication" do
    get "/api/v1/characters/#{characters(:one).id}"

    assert_response :unauthorized

    assert_equal "Bearer", response.headers["WWW-Authenticate"]
  end
end
