// E2E 용 가짜 카카오 지도 Javascript SDK. 브라우저 시험(사는곳 비교 — 지도로 위치 고르기)에서 프론트가 부르는 API 만
// 흉내 낸다(frontend/src/types/kakao-maps.d.ts, domains/home/hooks/use-place-map). 실제 지도는 그리지 않고 영역에
// 상태를 글자로 채운다. 지도 클릭·마커 클릭·핀 드래그·좌표→주소 응답은 window.__fakeKakaoMap 으로 조종한다.
// stub/mappings/kakao-map-sdk.json 이 GET /kakao-map/v2/maps/sdk.js 로 이 파일을 내려준다.
//
// 실제 SDK 에서 확인하기 어려운 성질도 흉내 낸다(프론트가 틀리면 시험에서 드러나게).
//   - clickable 이 아닌 마커를 누르면 마커의 click 리스너와 함께 지도의 click 도 마커 자리로 불린다.
//   - panTo 는 30ms 뒤에 옮기고(애니메이션) setLevel 은 바로 바꾼다 — 옮긴 뒤 배율을 바꾸면 glitches 로 남는다.
(function () {
  'use strict';

  var listeners = [];
  var maps = [];
  var markers = [];
  var loadCalls = [];
  var mapClicksFired = 0;
  // 좌표→주소 응답의 기본값: 도로명·지번이 다 있는 한 건.
  var geocodeDefaults = {
    status: 'OK',
    road: '경기 성남시 분당구 테스트로 123',
    jibun: '경기 성남시 분당구 삼평동 123-4',
  };
  var geocode = { calls: [] };
  resetGeocode();

  function resetGeocode() {
    geocode.status = geocodeDefaults.status;
    geocode.road = geocodeDefaults.road;
    geocode.jibun = geocodeDefaults.jibun;
  }

  function LatLng(lat, lng) {
    this.lat = lat;
    this.lng = lng;
  }
  LatLng.prototype.getLat = function () {
    return this.lat;
  };
  LatLng.prototype.getLng = function () {
    return this.lng;
  };

  function Size(width, height) {
    this.width = width;
    this.height = height;
  }

  function Map(el, options) {
    this.el = el;
    this.level = options.level;
    this.center = null;
    this.pendingPans = 0;
    this.glitches = 0;
    this.relayoutCalls = 0;
    this.calls = [];
    this.setCenter(options.center);
    // 실제 SDK 처럼 영역 안에 노드를 만든다 — 시험이 지도가 떴는지 DOM 으로 확인한다.
    var layer = document.createElement('div');
    layer.setAttribute('data-fake-kakao-map', '');
    layer.style.cssText =
      'position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;' +
      'background:#e8eef7;color:#3b5bdb;font:12px/1.5 sans-serif;pointer-events:none;';
    this.layer = layer;
    el.appendChild(layer);
    maps.push(this);
    this.render();
  }
  Map.prototype.record = function (call) {
    this.calls.push(call);
    if (this.calls.length > 40) this.calls.shift();
  };
  Map.prototype.setCenter = function (latlng) {
    this.center = latlng;
    this.render();
  };
  // 옮기는 데 30ms 가 걸린다(실제 애니메이션). 그 사이 setLevel 이 불리면 도착 위치가 어긋난 것으로 적어 둔다.
  Map.prototype.panTo = function (latlng) {
    var self = this;
    this.record('panTo ' + latlng.getLat() + ',' + latlng.getLng());
    this.pendingPans += 1;
    setTimeout(function () {
      self.pendingPans -= 1;
      self.setCenter(latlng);
    }, 30);
  };
  Map.prototype.setLevel = function (level) {
    this.record('setLevel ' + level + (this.pendingPans > 0 ? ' (옮기는 도중!)' : ''));
    if (this.pendingPans > 0) this.glitches += 1;
    this.level = level;
    this.render();
  };
  Map.prototype.getLevel = function () {
    return this.level;
  };
  // 영역 크기에 맞춰 다시 그린다. 실제 지도는 없으니 호출만 센다.
  Map.prototype.relayout = function () {
    this.relayoutCalls += 1;
  };
  Map.prototype.render = function () {
    if (!this.layer) return;
    var self = this;
    var shown = markers.filter(function (marker) {
      return marker.map === self;
    });
    this.layer.replaceChildren(
      document.createTextNode(
        '가짜 카카오 지도 (중심 ' +
          (this.center ? this.center.getLat() + ',' + this.center.getLng() : '없음') +
          ', 줌 ' +
          this.level +
          ')',
      ),
    );
    shown.forEach(function (marker) {
      var item = document.createElement('div');
      item.setAttribute('data-fake-kakao-marker', marker.draggable ? 'pin' : 'result');
      item.textContent =
        (marker.draggable ? '핀' : '마커') + ' ' + marker.position.getLat() + ',' + marker.position.getLng();
      self.layer.appendChild(item);
    });
  };

  function Marker(options) {
    options = options || {};
    this.position = options.position || null;
    this.draggable = !!options.draggable;
    this.clickable = !!options.clickable;
    this.title = options.title === undefined ? null : options.title;
    this.map = null;
    markers.push(this);
    if (options.map) this.setMap(options.map);
  }
  Marker.prototype.setMap = function (map) {
    var before = this.map;
    this.map = map || null;
    if (before && before !== this.map) before.render();
    if (this.map) this.map.render();
  };
  Marker.prototype.setPosition = function (position) {
    this.position = position;
    if (this.map) this.map.render();
  };
  Marker.prototype.getPosition = function () {
    return this.position;
  };

  function addListener(target, type, handler) {
    listeners.push({ target: target, type: type, handler: handler });
  }
  function removeListener(target, type, handler) {
    listeners = listeners.filter(function (entry) {
      return !(entry.target === target && entry.type === type && entry.handler === handler);
    });
  }
  function fire(target, type, event) {
    listeners.slice().forEach(function (entry) {
      if (entry.target === target && entry.type === type) entry.handler(event);
    });
  }
  function fireMapClick(map, latlng) {
    mapClicksFired += 1;
    fire(map, 'click', { latLng: latlng });
  }
  // 마커를 누른다. 실제 SDK 처럼 clickable 이 아닌 마커는 지도의 click 도 마커 자리로 새게 한다(clickable 마커는
  // 막는다). forceMapClick 을 주면 clickable 여부와 상관없이 새게 한다 — 프론트의 두 번째 방어(지도 클릭 가드)를
  // 따로 보려고.
  function clickMarker(marker, forceMapClick) {
    fire(marker, 'click', undefined);
    if (marker.map !== null && (!marker.clickable || forceMapClick)) fireMapClick(marker.map, marker.position);
  }

  function Geocoder() {}
  // x 가 경도, y 가 위도다. 실제 SDK 처럼 비동기로 답한다(기본은 바로; config.geocodeDelayMs 로 늦추고,
  // config.geocodeHang 이면 영영 답하지 않는다).
  Geocoder.prototype.coord2Address = function (x, y, callback) {
    var config = window.__fakeKakaoMapConfig || {};
    var status = geocode.status;
    var road = geocode.road;
    var jibun = geocode.jibun;
    geocode.calls.push([x, y]);
    if (config.geocodeHang) return;
    setTimeout(function () {
      if (status !== 'OK') {
        callback(null, status);
        return;
      }
      callback(
        [
          {
            road_address: road === null ? null : { address_name: road },
            address: jibun === null ? null : { address_name: jibun },
          },
        ],
        'OK',
      );
    }, config.geocodeDelayMs || 0);
  };

  var core = {
    Map: Map,
    LatLng: LatLng,
    Size: Size,
    Marker: Marker,
    event: { addListener: addListener, removeListener: removeListener },
    services: { Status: { OK: 'OK', ZERO_RESULT: 'ZERO_RESULT', ERROR: 'ERROR' }, Geocoder: Geocoder },
  };

  // autoload=false: 스크립트를 불러온 직후에는 kakao.maps 에 load 만 있고, load 를 부르면 나머지가 채워진 뒤 콜백이
  // 비동기로 불린다. 스크립트가 불러오기 전에 window.__fakeKakaoMapConfig 를 두면 실패 경로도 흉내 낸다.
  //   neverReady:     등록 안 된 도메인 — 실제 SDK 는 alert 를 띄우고 콜백을 아예 부르지 않는다(시간 초과로 넘어가야 한다).
  //   failLoad:       오류 콜백을 부른다(실패로 넘어가야 한다).
  //   geocodeDelayMs: 좌표→주소 응답을 이 만큼 늦춘다("주소 찾는 중…" 상태를 보려고).
  //   geocodeHang:    좌표→주소 응답을 영영 하지 않는다(프론트의 시간 초과로 넘어가야 한다).
  var mapsNamespace = {
    load: function (init, fail) {
      loadCalls.push({ hasInit: typeof init === 'function', hasFail: typeof fail === 'function' });
      setTimeout(function () {
        var options = window.__fakeKakaoMapConfig || {};
        if (options.neverReady) return;
        Object.keys(core).forEach(function (key) {
          mapsNamespace[key] = core[key];
        });
        if (options.failLoad) {
          if (typeof fail === 'function') fail();
          return;
        }
        init();
      }, 0);
    },
  };

  // 대화창이 열릴 때마다 지도·핀이 새로 만들어지므로 가장 나중에 만든 것을 쓴다.
  function lastMap() {
    return maps.length > 0 ? maps[maps.length - 1] : null;
  }
  function lastPin() {
    for (var i = markers.length - 1; i >= 0; i -= 1) {
      if (markers[i].draggable) return markers[i];
    }
    return null;
  }

  window.__fakeKakaoMap = {
    // 지도를 클릭한다: 지도의 click 리스너에 { latLng } 를 넘긴다.
    click: function (lat, lng) {
      fireMapClick(lastMap(), new LatLng(lat, lng));
    },
    // 핀을 옮기고 dragend 를 부른다. 핀이 아직 지도에 없으면(고른 위치 없음) 실제 드래그와 같이 먼저 올린다.
    dragPinTo: function (lat, lng) {
      var pin = lastPin();
      if (pin === null) throw new Error('핀이 없다 — 대화창의 지도가 아직 만들어지지 않았다');
      if (pin.map === null) pin.setMap(lastMap());
      pin.setPosition(new LatLng(lat, lng));
      fire(pin, 'dragend', undefined);
    },
    // 검색 결과 마커(드래그 불가)를 클릭한다. index 는 지도에 올라간 순서다(검색 결과 순서).
    clickMarker: function (index, forceMapClick) {
      var shown = markers.filter(function (marker) {
        return marker.map !== null && !marker.draggable;
      });
      if (shown[index] === undefined) throw new Error('마커 ' + index + ' 이 없다');
      clickMarker(shown[index], forceMapClick === true);
    },
    // 핀을 누르기만 한다(dragend 는 없다).
    clickPin: function (forceMapClick) {
      var pin = lastPin();
      if (pin === null || pin.map === null) throw new Error('지도 위의 핀이 없다');
      clickMarker(pin, forceMapClick === true);
    },
    // 좌표→주소 응답을 바꾼다. status 가 'OK' 가 아니면 주소 없이 실패로 답한다. 인자 없이 부르면 기본값이다.
    setGeocode: function (status, road, jibun) {
      geocode.status = status || geocodeDefaults.status;
      geocode.road = road === undefined ? geocodeDefaults.road : road;
      geocode.jibun = jibun === undefined ? geocodeDefaults.jibun : jibun;
    },
    // 지금 상태(지도·마커·리스너·요청 기록). JSON 으로 바로 찍힌다.
    state: function () {
      return {
        loadCalls: loadCalls.slice(),
        mapClicksFired: mapClicksFired,
        maps: maps.map(function (map) {
          return {
            center: map.center ? [map.center.getLat(), map.center.getLng()] : null,
            level: map.level,
            relayoutCalls: map.relayoutCalls,
            glitches: map.glitches,
            calls: map.calls.slice(),
          };
        }),
        markers: markers
          .filter(function (marker) {
            return marker.map !== null;
          })
          .map(function (marker) {
            return {
              lat: marker.position.getLat(),
              lng: marker.position.getLng(),
              draggable: marker.draggable,
              clickable: marker.clickable,
              title: marker.title,
            };
          }),
        listeners: listeners.map(function (entry) {
          return { target: entry.target instanceof Map ? 'map' : 'marker', type: entry.type };
        }),
        geocodeCalls: geocode.calls.slice(),
      };
    },
    // 기록을 지운다(시나리오 사이에). 이미 만든 지도·마커 객체는 그대로다.
    reset: function () {
      listeners = [];
      loadCalls = [];
      mapClicksFired = 0;
      geocode.calls = [];
      resetGeocode();
    },
  };

  window.kakao = { maps: mapsNamespace };
})();
