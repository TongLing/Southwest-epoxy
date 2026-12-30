require "test_helper"

class WelcomeControllerTest < ActionDispatch::IntegrationTest
  test "homepage presents services and navigation" do
    get root_url

    assert_response :success
    assert_select "h1", /A better floor/
    assert_select "section#services"
    assert_select "section#benefits"
    assert_select "section#process"
    assert_select 'a[href="#services"]'
  end
end
