require "test_helper"

class CorsTest < ActionDispatch::IntegrationTest
  ALLOWED = [
    "http://localhost:8081",
    "http://127.0.0.1:8081",
    "http://100.101.102.103:8081",
    "http://laptop.tail1234.ts.net:8081",
    "https://laptop.tail1234.ts.net",
    "http://#{Tailscale::HOST_NAME}:8081",
  ].freeze

  REJECTED = [
    "http://#{Tailscale::HOST_NAME}-other:8081",
    "https://#{Tailscale::HOST_NAME}:8081",
    "http://192.168.1.20:8081",
    "https://example.com",
    "https://100.101.102.103:8081",
    "http://100.63.255.255:8081",
    "http://100.128.0.1:8081",
    "http://ts.net.example.com",
    "https://laptop.tail9999.ts.net",
    "http://laptop.tail9999.ts.net:8081",
    "https://evil.laptop.tail1234.ts.net",
  ].freeze

  test "allows local and Tailscale origins" do
    ALLOWED.each do |origin|
      get api_v1_characters_url, headers: { "Origin" => origin }

      assert_equal origin, response.headers["Access-Control-Allow-Origin"], origin
    end
  end

  test "allows a read or a JSON write with the bearer token in a preflight" do
    { "GET" => "1", "PATCH" => "1/notes", "POST" => "1/money" }.each do |method, path|
      preflight(ALLOWED.third, method, path)

      assert_equal ALLOWED.third, response.headers["Access-Control-Allow-Origin"], method

      assert_includes response.headers["Access-Control-Allow-Methods"], method

      assert_equal %w[authorization content-type],
        response.headers["Access-Control-Allow-Headers"].downcase.split(/,\s*/).sort, method
    end
  end

  test "refuses a preflight for a method the API doesn't use" do
    %w[PUT DELETE].each do |method|
      preflight(ALLOWED.first, method, "1/notes")

      assert_nil response.headers["Access-Control-Allow-Origin"], method
    end
  end

  test "rejects LAN, public, non-Tailscale and other tailnets' origins" do
    REJECTED.each do |origin|
      get api_v1_characters_url, headers: { "Origin" => origin }

      assert_nil response.headers["Access-Control-Allow-Origin"], origin

      preflight(origin, "PATCH", "1/notes")

      assert_nil response.headers["Access-Control-Allow-Origin"], "#{origin} preflight"
    end
  end

  private

  def preflight(origin, method, path)
    options "/api/v1/characters/#{path}", headers: {
      "Origin" => origin,
      "Access-Control-Request-Method" => method,
      "Access-Control-Request-Headers" => "authorization,content-type",
    }
  end
end
