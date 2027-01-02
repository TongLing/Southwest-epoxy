require "test_helper"

class OrdersControllerTest < ActionDispatch::IntegrationTest
  setup do
    Order.delete_all
    Order.create!(order_number: "2026100", customer_name: "Jane Doe", customer_phone: "555-0100",
                  scheduled_date: "01/05/2027", scheduled_time: "09:00", address: "12 Elm St, Houston, TX",
                  garage_size: "2 Car Garage Epoxy", square_foot: 400, require_sanding: 1,
                  epoxy_color_name: "Silver", epoxy_color_code: "S1")
    Order.create!(order_number: "2026101", customer_name: "Joe Roe", scheduled_date: "02/10/2027",
                  address: "99 Oak Ave, Austin, TX")
  end

  test "lists only orders scheduled in 2027 until past orders are requested" do
    Order.create!(order_number: "2026102", scheduled_date: "12/31/2026")
    Order.create!(order_number: "2026103")

    get orders_path

    assert_select "a[href=?]", order_path("2026100")
    assert_select "a[href=?]", order_path("2026102"), count: 0
    assert_select "a[href=?]", order_path("2026103"), count: 0
    assert_select "a[href=?]", orders_path(past: 1, anchor: "past"), text: "Show past orders"

    get orders_path(past: 1)

    %w[2026100 2026102 2026103].each { |number| assert_select "a.btn[href=?]", order_path(number), count: 1 }
  end

  test "lists orders with a view action but no save image, edit or delete" do
    get orders_path

    assert_response :success
    assert_select "a[href=?]", order_path("2026100"), text: "View"
    assert_select "button[data-save-image]", count: 0
    assert_select "a[href=?]", edit_order_path("2026101"), count: 0
    assert_select "button[data-delete]", count: 0
  end

  test "next job shows its details and who will do it" do
    travel_to Time.utc(2027, 1, 2, 18)

    get orders_path
    assert_select ".next-job > :first-child", text: /\A\s*2 more people needed for this project\.\s*\z/
    assert_select ".next-job dd", text: "Jane Doe"
    assert_select ".next-job dd", text: "01/05/2027 09:00"
    assert_select ".next-job dd", text: "2 Car Garage Epoxy"
    assert_select ".next-job figcaption", text: "Silver (S1)"
    assert_select ".next-job .job-color a[href=?] img", order_path("2026100")
    assert_select ".next-job .job-crew", text: /No one has registered.*once the job is confirmed/m
    assert_select ".next-job .actions button[disabled]", text: "Register for job (opens once confirmed)"
    assert_select ".next-job [data-register]", count: 0

    Order.find("2026100").update!(project_status: "confirmed")
    get orders_path
    assert_select ".next-job .job-crew button[data-register=?]", "2026100", text: "Click here"
    assert_select ".next-job .actions button[data-register=?]", "2026100", text: "Register for job"

    Order.find("2026100").update!(assign_to_name: ["Al"], assign_to_phone_number: ["7135550001"])
    get orders_path
    assert_select ".next-job .job-needed", text: /1 more person needed/

    Order.find("2026100").update!(assign_to_name: ["Al", "Bo"], assign_to_phone_number: ["7135550001", "7135550002"])
    get orders_path
    assert_select ".next-job .job-needed", text: /No more people needed/
    assert_select ".next-job .job-crew", text: /Al and Bo will go to finish the job/
    assert_select ".next-job .actions button[disabled]", text: "Crew is full"
    assert_select ".next-job [data-register]", count: 0
  end

  test "lists newest orders first and highlights the next job by Texas date, skipping void ones" do
    Order.create!(order_number: "2027001", scheduled_date: "01/06/2027", project_status: "void")

    # 2 a.m. UTC on January 6 is still January 5 in Texas.
    travel_to Time.utc(2027, 1, 6, 2) do
      get orders_path
    end

    assert_equal %w[#2027001 #2026101 #2026100], css_select(".item b").map(&:text)
    assert_equal ["#2026100"], css_select(".item.next-job b").map(&:text)
  end

  test "show page embeds the order data for the card renderer" do
    get order_path("2026100")

    assert_response :success
    assert_select "#viewCard"
    data = JSON.parse(css_select("script#order-data").first.text)
    assert_equal "Jane Doe", data["customer_name"]
    assert_equal true, data["require_sanding"]
    assert_equal "Silver", data["epoxy_color_name"]
  end

  test "create page suggests the next order number and defaults the status to pending" do
    get create_order_path

    assert_response :success
    assert_select "form[data-next-order-number=?]", "2027001"
    assert_select "form select[name=project_status] option[selected]", text: "pending"
  end

  test "script URL is versioned by content so browsers pick up changes" do
    get create_order_path

    digest = Digest::MD5.file(Rails.public_path.join("epoxy/order.js")).hexdigest.first(12)
    assert_select "script[src=?]", "/epoxy/order.js?v=#{digest}"
  end

  test "edit page embeds the order data for prefill and selects the current status" do
    Order.find("2026101").update!(project_status: "invoiced")

    get edit_order_path("2026101")

    assert_response :success
    data = JSON.parse(css_select("script#order-data").first.text)
    assert_equal "2026101", data["order_number"]
    assert_select "form select[name=project_status] option[selected]", text: "invoiced"
  end

  test "search page renders the address search box" do
    get search_orders_path

    assert_response :success
    assert_select "input#sInput"
  end

  test "changes the project status from the show page and shows it on the list" do
    patch order_path("2026100"), params: { project_status: "paid complete" }
    assert_redirected_to order_path("2026100")

    follow_redirect!
    assert_select "select#project_status option[selected]", text: "paid complete"

    get orders_path
    assert_select "em.pill.paid-complete", text: "paid complete"
    assert_select "em.pill.pending", text: "pending"
  end

  test "rejects an unknown project status" do
    patch order_path("2026100"), params: { project_status: "done" }

    assert_response 422
    assert_equal "pending", Order.find("2026100").project_status
  end

  test "offers registration only for confirmed jobs with an open spot" do
    Order.find("2026100").update!(project_status: "confirmed")

    get orders_path
    assert_select "button[data-register=?]", "2026100"
    assert_select "button[data-register=?]", "2026101", count: 0

    Order.find("2026100").update!(assign_to_name: ["Al", "Bo"], assign_to_phone_number: ["7135550001", "7135550002"])

    get order_path("2026100")
    assert_select "button[data-register]", count: 0
    assert_select ".item span", text: "Registered for the job: Al (713)-555-0001, Bo (713)-555-0002"
  end

  test "returns not found for an unknown order" do
    get order_path("2026999")

    assert_response :not_found
  end
end
