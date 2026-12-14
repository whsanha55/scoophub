// E2E 용 가짜 카카오 지도 Javascript SDK. 브라우저 시험(사는곳 비교 — 지도로 위치 고르기)에서 프론트가 부르는 API 만
// 흉내 낸다(frontend/src/types/kakao-maps.d.ts, domains/home/hooks/use-place-map). 실제 지도는 그리지 않고 영역에
// 상태를 글자로 채운다. 지도 클릭·핀 드래그·좌표→주소 응답은 window.__fakeKakaoMap 으로 조종한다.
// stub/mappings/kakao-map-sdk.json 이 GET /kakao-map/v2/maps/sdk.js 로 이 파일을 내려준다.
(function () {
  'use strict';

  var listeners = [];
  var maps = [];
  var markers = [];
  var loadCalls = [];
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
  Map.prototype.setCenter = function (latlng) {
    this.center = latlng;
    this.render();
  };
  Map.prototype.panTo = function (latlng) {
    this.setCenter(latlng);
  };
  Map.prototype.setLevel = function (level) {
    this.level = level;
    this.render();
  };
  Map.prototype.getLevel = function () {
    return this.level;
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

  function Geocoder() {}
  // x 가 경도, y 가 위도다. 실제 SDK 처럼 비동기로 답한다(기본은 바로; config.geocodeDelayMs 로 늦출 수 있다).
  Geocoder.prototype.coord2Address = function (x, y, callback) {
    var status = geocode.status;
    var road = geocode.road;
    var jibun = geocode.jibun;
    var delay = (window.__fakeKakaoMapConfig || {}).geocodeDelayMs || 0;
    geocode.calls.push([x, y]);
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
    }, delay);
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
  //   neverReady: 등록 안 된 도메인 — 실제 SDK 는 alert 를 띄우고 콜백을 아예 부르지 않는다(시간 초과로 넘어가야 한다).
  //   failLoad:   오류 콜백을 부른다(실패로 넘어가야 한다).
  //   geocodeDelayMs: 좌표→주소 응답을 이 만큼 늦춘다("주소 찾는 중…" 상태를 보려고).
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
      fire(lastMap(), 'click', { latLng: new LatLng(lat, lng) });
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
    clickMarker: function (index) {
      var shown = markers.filter(function (marker) {
        return marker.map !== null && !marker.draggable;
      });
      if (shown[index] === undefined) throw new Error('마커 ' + index + ' 이 없다');
      fire(shown[index], 'click', undefined);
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
        maps: maps.map(function (map) {
          return { center: map.center ? [map.center.getLat(), map.center.getLng()] : null, level: map.level };
        }),
        markers: markers
          .filter(function (marker) {
            return marker.map !== null;
          })
          .map(function (marker) {
            return { lat: marker.position.getLat(), lng: marker.position.getLng(), draggable: marker.draggable };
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
      geocode.calls = [];
      resetGeocode();
    },
  };

  window.kakao = { maps: mapsNamespace };
})();
