"use strict";


window.onload = main;
var colorNodes_file = new Array();
var opacityNodes_file = new Array();



var START = 0;
// canvas width larger than 512 when full screen, need to change
function IsMouseOnCanvas(e)
{  
   const canvasW = canvas.getBoundingClientRect().width;
   const canvasH = canvas.getBoundingClientRect().height;
    if((event.clientX - canvas.getBoundingClientRect().left) > (canvasW)
       ||(event.clientX - canvas.getBoundingClientRect().left) < 0.0
       ||(event.clientY -canvas.getBoundingClientRect().top) > (canvasH)
       ||(event.clientY - canvas.getBoundingClientRect().top) < 0.0){
           return false;
       }
      
    return true;
}
function mouseMotion(x, y) {
    var lastquat;
    if (m_mousex != x || m_mousey != y) {
     /*   lastquat = trackball(
                  (-2.0*m_mousex + canvas.width) / canvas.width,;
                  (-canvas.height + 2.0*m_mousey) / canvas.height,
                  (-2.0*x +canvas.width) / canvas.width,
                  (-canvas.height + 2.0*y) / canvas.height);*/
        lastquat = trackball((2.0 * m_mousex - canvas.width) / canvas.width, (canvas.height - 2.0 * m_mousey) / canvas.height, (2.0 * x - canvas.width) / canvas.width, (canvas.height - 2.0 * y) / canvas.height);

        m_curquat = add_quats(lastquat, m_curquat);
        m_mousex = x;
        m_mousey = y;
    }
}

function LoadData() {
    data_select = document.getElementById("data");
    var filepath1 = "file:///C:/Users/23626/Desktop/webgl_volumerender/App1/";
    filepath1 += data_select.value.toString();
    filepath1 += ".txt";

    $.get(filepath1, function(data, status) {
        if (status == "success")
            dimDesc = data;
        //  console.log(test);    
    });
    var buffer2 = dimDesc.split(/[\s\n]/);
    volSizeX = parseInt(buffer2[0]);
    volSizeY = parseInt(buffer2[1]);
    volSizeZ = parseInt(buffer2[2]);
    MaxEdgeSize = volSizeX > volSizeY ? volSizeX : volSizeY;
    MaxEdgeSize = MaxEdgeSize > volSizeZ ? MaxEdgeSize : volSizeZ;
    refSampleRate = 1.0 / (MaxEdgeSize / 2.0);
    $.get('file:///C:/Users/23626/Desktop/webgl_volumerender/App1/TF.txt', function(data, status) {
        test = data;
        //  console.log(test);    
    });

    var buffer1 = test.split(/[\s\n]/);
    var num = parseInt(buffer1[0]);
    var k = 1;
    for (var i = 0; i < num; i++) {
        transferFunc_large_data[k - 1] = parseFloat(buffer1[k]);
        k++;
        transferFunc_large_data[k - 1] = parseFloat(buffer1[k]);
        k++;
        transferFunc_large_data[k - 1] = parseFloat(buffer1[k]);
        k++;
        transferFunc_large_data[k - 1] = parseFloat(buffer1[k]);
        k++;
    }
    var translate = 17;
    for (var i = 0; i < num - translate; i++) {
        transferFunc_large_data[i * 4 + 3] = transferFunc_large_data[(i + translate) * 4 + 3];
    }
}


function resetPreferredSetting(){
      
        document.getElementById('slider_sliceX').value = 1.0;
        document.getElementById('slider_sliceY').value = 1.0;
        document.getElementById('slider_sliceZ').value = 1.0;
        document.getElementById('slider_sliceX_min').value = 0.0;
        document.getElementById('slider_sliceY_min').value = 0.0;
        document.getElementById('slider_sliceZ_min').value = 0.0;
        document.getElementById('slider_ambient').value = 0.2;
        document.getElementById('slider_diffuse').value = 1.0;
        document.getElementById('slider_sampleRate').value = preferred_sampleRate;
        document.getElementById('slider_specular').value = 1.0;
        document.getElementById('slider_shiness').value = 128.0;;
        document.getElementById('slider_contrast').value = 0.2;
        document.getElementById('show_Axis').checked = false;  
        document.getElementById('item2').checked = true;  


       
    
        IsOrthogonal = 0;
        showAxis = 0;

        scale_cof = preferred_scale;
        m_curquat = preferred_transQuaterian.slice(0,preferred_transQuaterian.length);
        translateX = preferred_translateX;
        translateY = preferred_translateY;

        var temp = parseInt(translateX * 1000);
        translateX = parseFloat(temp/1000);
        temp = parseInt(translateY * 1000);
        translateY = parseFloat(temp/1000);
        temp = parseInt(scale_cof * 1000);
        scale_cof = parseFloat(temp/1000);

        document.getElementById('slider_translateX').value = translateX;
        document.getElementById('slider_translateY').value = translateY;
        document.getElementById('slider_scale').value = scale_cof;

        interfaceParaInitialization();
          
        if(colorNodes_file.length > 0){
             colorPickerNodes.splice(0,colorPickerNodes.length);
             channel_svg.selectAll("circle").remove();
             for(var i = 0;i< colorNodes_file.length;i++) {
                  var nodes = {
                         color: d3.rgb(colorNodes_file[i].color),
                         cx: colorNodes_file[i].cx
                  };
                  colorPickerNodes.push(nodes);
                  channel_svg.append("circle").attr("cx",colorNodes_file[i].cx).attr("cy", channel_canvas_height/2).attr("r", circle_ridius).style("fill", nodes.color).style("stroke", "black").style("stroke-width", "2px");
             }
             constructColorArray();
             channel_canvas.each(render);
             var circles = channel_svg.selectAll("circle").on("dblclick", doubleclick).on('mouseover', function(){
                         currentObject = d3.select(this).style("stroke","black").style("stroke-width", "4px");
                         var value = currentObject.attr('cx');
                         if(value<=(circle_ridius + stroke_width))value = 0;
                         else if(value>=(width - circle_ridius - circle_ridius)) value = 255;
                         else {
                                value = value / width;
                                var temp = parseInt(value * 255 * 10);
                                value = temp/10.0;
                         }
                         node_tooltip.style('visibility', 'visible').text(value).style('top', (event.pageY - 10)+'px').style('left',(event.pageX+10)+'px');
             }).on('mouseout',function(){
                    d3.select(this).style("stroke","black").style("stroke-width", "2px");
                    node_tooltip.style('visibility', 'hidden');
                    currentObject = null;
             });
             circles.call(d3.behavior.drag().on("drag", dragged));
         }
      if(opacityNodes_file.length > 0){
            opacityNodes.splice(0,opacityNodes.length);
            svg3.selectAll("circle").remove();
            for(var i = 0;i< opacityNodes_file.length;i++) {
                 var nodes = {
                     opacity: opacityNodes_file[i].opacity,
                     cx: opacityNodes_file[i].cx,
                     cy: opacityNodes_file[i].cy
                 };
                opacityNodes.push(nodes);
                svg3.append("circle").attr("cx",opacityNodes_file[i].cx).attr("cy", opacityNodes_file[i].cy).attr("r", circle_ridius).style("fill", "white").style("stroke", "black").style("stroke-width", "2px");
            } 
             var circles = svg3.selectAll("circle").call(d3.behavior.drag().on("drag", dragOnSvg3)).on("mouseover",function(){
               currentObject = d3.select(this).style("stroke","black").style("stroke-width", "4px");
               var value = currentObject.attr('cy');
               if(value>=(svg3_height - circle_ridius - stroke_width - shadow_range))value = 0.0;
               else if(value<=(circle_ridius + stroke_width + shadow_range )) value = 1.0;
               else value = 1.0 - value / svg3_height;
               var temp = parseInt(value * 100);
               value = parseFloat(temp/100.0);
               node_tooltip.style('visibility', 'visible').text(value).style('top', (event.pageY - 10)+'px').style('left',(event.pageX+10)+'px');
             }).on("mouseout",function(){
                 d3.select(this).style("stroke","black").style("stroke-width", "2px");
                 currentObject = null; 
                 node_tooltip.style('visibility', 'hidden');
             });
            constructOpacityArray();
            svg3.select("path").attr("d", lineFunc(opacityNodes)).attr("stroke", "black").attr("stroke-width", 2).attr("fill", "none");
       }
}

function updateDataDescription()
{
    data_select = document.getElementById("data").value.toString();
    var name_desc =  document.getElementById("dataInfoName");
    var dim_desc = document.getElementById("dataInfoDim");
    var variable_desc = document.getElementById("dataInfoVariable");
    var data_desc = document.getElementById("dataDescription");
    name_desc.innerHTML = data_select;
    var desc_filepath = "./data-description/";
    desc_filepath += data_select;
    desc_filepath += ".txt";

    $.get(desc_filepath, function(data, status) {
        if (status == "success"){ 
          var buffer = data;
      //    buffer = buffer.replace(/\ +/g,""); 
       //   buffer = buffer.replace(/[\r\n]/g,"");  
          var name_index = buffer.indexOf("Name:");
          var dim_index = buffer.indexOf("Dimension:");
          var variable_index = buffer.indexOf("Variable:");
          var data_index = buffer.indexOf("Description:");
          var name = buffer.slice(name_index+5,dim_index);
          var dim = buffer.slice(dim_index + 10,variable_index);
          var variable = buffer.slice(variable_index + 9,data_index);
          var desc = buffer.slice(data_index + 12, buffer.length);
          name_desc.innerHTML = name;
          dim_desc.innerHTML = dim;
          variable_desc.innerHTML = variable;
          data_desc.innerHTML = desc;

          var temp;
        }   
    },"text");
}
function LoadVolumeData()
{
    if (!gl) {
         return;
    }
   // loadibng = true
    drawVolume = 0;

    gl.clearColor(1.0, 1.0, 1.0, 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    data_select = document.getElementById("data").value.toString();

    document.getElementById('volume_spinner').style.visibility = "visible";

    var filepath1 = "./transfunc/";
    var tf_color_filepath = filepath1 + data_select.toString()  + "_color.txt";
    tf_color_filepath.slice(0,tf_color_filepath.indexOf("_"));
    var tf_opacity_filepath = filepath1  + data_select.toString() + "_opacity.txt";
    filepath1 += data_select;
   
    filepath1 += ".txt";
    
      
    $.get(filepath1, function(data, status) {
        if (status == "success") dimDesc = data;

          var buffer = dimDesc.split(/[\s\n]/);
          volSizeX = parseInt(buffer[0]);
          volSizeY = parseInt(buffer[1]);
          volSizeZ = parseInt(buffer[2]);

          MaxEdgeSize = volSizeX > volSizeY ? volSizeX : volSizeY;
          MaxEdgeSize = MaxEdgeSize > volSizeZ ? MaxEdgeSize : volSizeZ;
          refSampleRate = 1.0 / (MaxEdgeSize / 2.0);

          preferred_scale = parseFloat(buffer[3]);
          preferred_transQuaterian.splice(0,preferred_transQuaterian.length);
          preferred_transQuaterian.push(parseFloat(buffer[4]));
          preferred_transQuaterian.push(parseFloat(buffer[5]));
          preferred_transQuaterian.push(parseFloat(buffer[6]));
          preferred_transQuaterian.push(parseFloat(buffer[7]));
          preferred_translateX = parseFloat(buffer[8]);
          preferred_translateY = parseFloat(buffer[9]);
          
          preferred_sampleRate = parseFloat(buffer[10]);
          resetPreferredSetting();
         
        //  console.log(test);    
    },"text");
    $.get(tf_color_filepath, function(data, status) {
        if (status == "success"){
            colorNodes_file.splice(0,colorNodes_file.length);
            var buffer = data.split(/[\s\n]/);
            buffer = buffer.filter(function(item) { return item.trim() !== ""; });
            var num = parseInt(buffer[0]);
            var k = 1;
            for(var i = 0;i<num && k+2 < buffer.length;i++){
                var cx = parseInt(buffer[k++]);
                var r = parseFloat(buffer[k++]);
                var g = parseFloat(buffer[k++]);
                var b = parseFloat(buffer[k++]);
                if (!isNaN(cx) && !isNaN(r) && !isNaN(g) && !isNaN(b)) {
                    var node = {cx: cx, color: d3.rgb(r, g, b)};
                    colorNodes_file.push(node);
                }
            }
            resetPreferredSetting();
        }
        else colorNodes_file.splice(0,colorNodes_file.length);

         
        //  console.log(test);    
    },"text");
    $.get(tf_opacity_filepath, function(data, status) {
        if (status == "success"){
            opacityNodes_file.splice(0,opacityNodes_file.length);
            var buffer = data.split(/[\s\n]/);
            buffer = buffer.filter(function(item) { return item.trim() !== ""; });
            var num = parseInt(buffer[0]);
            var k = 1;
            for(var i = 0;i<num && k+2 < buffer.length;i++){
                var opacity = parseFloat(buffer[k++]);
                var cx = parseFloat(buffer[k++]);
                var cy = parseFloat(buffer[k++]);
                if (!isNaN(opacity) && !isNaN(cx) && !isNaN(cy)) {
                    var node = {opacity: opacity, cx: cx, cy: cy};
                    opacityNodes_file.push(node);
                }
            }
             resetPreferredSetting();
        }
        else opacityNodes_file.splice(0,opacityNodes_file.length);     
        //  console.log(test);    
    },"text");

//    console.log(volSizeX);
//    var filepath = "file:///C:/Users/23626/Desktop/webgl_volumerender/App1/data/";
    var filepath = "./volume/";
    filepath += data_select;
    filepath += ".dat";
    volume_data = null;
    var oReq = new XMLHttpRequest();
    oReq.open("GET", filepath, true);
    oReq.responseType = "arraybuffer";
    oReq.onreadystatechange = function() {
        if (oReq.readyState == oReq.DONE) {
           
            var arrayBuffer = oReq.response;
            volume_data = null;
            volume_data = new Float32Array(arrayBuffer);

            var min = 999999;
            var max = -999999;
            for (var i = 0; i < volume_data.length; i++) {

                min = volume_data[i] > min ? min : volume_data[i];
                max = volume_data[i] > max ? volume_data[i] : max;
            }
            for (var i = 0; i < volume_data.length; i++) {
                volume_data[i] = (volume_data[i] - min) / (max - min);
            }
            drawVolume = 1.0;
            updateVolumeView = 1;
            gl.deleteTexture(volumeTexture);
            volumeTexture = gl.createTexture();

             gl.activeTexture(gl.TEXTURE1);
             gl.bindTexture(gl.TEXTURE_3D, volumeTexture);
             gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
             gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
             gl.texParameterf(gl.TEXTURE_3D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
             gl.texParameterf(gl.TEXTURE_3D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
             gl.texParameterf(gl.TEXTURE_3D, gl.TEXTURE_WRAP_R, gl.CLAMP_TO_EDGE);

             gl.texStorage3D(gl.TEXTURE_3D, 1, gl.R32F, volSizeX, volSizeY, volSizeZ);
             gl.texSubImage3D(gl.TEXTURE_3D, 0, 0, 0, 0, volSizeX, volSizeY, volSizeZ, gl.RED, gl.FLOAT, volume_data);

             $("#data").removeAttr("disabled");
             document.getElementById('volume_spinner').style.visibility = "hidden";
             oReq = null;

        }
    }
   oReq.send(null);
   $("#data").attr("disabled","disabled");
   updateDataDescription();
}
function drawBoundingBox() {


    gl.useProgram(vol_border_program);
    var u_ctMatrixLoc = gl.getUniformLocation(vol_border_program, 'ctMatrix');
    var scaleMatrixLoc = gl.getUniformLocation(vol_border_program, 'scale_Matrix');

    gl.uniformMatrix4fv(u_ctMatrixLoc, false, flatten(ctMatrix));

    gl.bindBuffer(gl.ARRAY_BUFFER, boundingBoxVerticeBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, vertices1, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
    gl.bindBuffer(gl.ARRAY_BUFFER, boundingBoxVerticeBuffer);
    var vertexPosLocation = 0;
    gl.vertexAttribPointer(vertexPosLocation, 4, gl.FLOAT, false, 0, 0);
    gl.enableVertexAttribArray(vertexPosLocation);
    
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, boundingBoxindexBuffer);
    gl.drawElements(gl.LINES, boundingBoxIndex.length, gl.UNSIGNED_SHORT, 0);
  //  gl.deleteProgram(program);

}
function drawViewPort(){
 // draw volume viewport   
 
    gl.useProgram(vol_viewport_program);
 
    gl.bindBuffer(gl.ARRAY_BUFFER, viewPortBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, viewPortVertices, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);

    gl.bindBuffer(gl.ARRAY_BUFFER, viewPortBuffer);
    var vertexPosLocation = 0;
    gl.vertexAttribPointer(vertexPosLocation, 4, gl.FLOAT, false, 0, 0);
    gl.enableVertexAttribArray(vertexPosLocation);
    
    var width = gl.getParameter(gl.LINE_WIDTH);
    gl.lineWidth(5.0);
    gl.drawArrays(gl.LINES,0,viewPortVertices.length/4);
  //  gl.deleteProgram(vol_viewport_program);
}
function drawAxis() {
    
 

    gl.useProgram(vol_axis_program);

    var u_ctMatrixLoc = gl.getUniformLocation(vol_axis_program, 'ctMatrix');
    var u_projectMatrixLoc = gl.getUniformLocation(vol_axis_program, 'projMatrix');
    var u_viewMatrixLoc = gl.getUniformLocation(vol_axis_program, 'viewtransMatrix');
    var u_lookatMatrixLoc = gl.getUniformLocation(vol_axis_program, 'viewMatrix');
    var u_transMatrixLoc = gl.getUniformLocation(vol_axis_program, 'transMatrix');
    var u_IsOrthogonal = gl.getUniformLocation(vol_axis_program, 'IsOrthogonal');
   // var u_vec3 = gl.getUniformLocation(program, 'temp');
  
    gl.uniformMatrix4fv(u_ctMatrixLoc, false, flatten(ctMatrix));
    gl.uniformMatrix4fv(u_projectMatrixLoc, false, flatten(projMatrix));
    gl.uniformMatrix4fv(u_viewMatrixLoc, false, flatten(axis_mvMatrix));
    gl.uniformMatrix4fv(u_lookatMatrixLoc, false, flatten(lookatMatrix));
    gl.uniformMatrix4fv(u_transMatrixLoc, false, flatten(trans_Matrix));
    gl.uniform1i(u_IsOrthogonal, IsOrthogonal);
  //  gl.uniform3fv(u_vec3,eye_up);

    gl.bindBuffer(gl.ARRAY_BUFFER, axisVerticeBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, xAxisVertices, gl.STATIC_DRAW);
    var vertexPosLocation = 0;
    gl.vertexAttribPointer(vertexPosLocation, 3, gl.FLOAT, false, 0, 0);
    gl.enableVertexAttribArray(vertexPosLocation);

    gl.bindBuffer(gl.ARRAY_BUFFER, axisColorBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, xAxisVerticesColor, gl.STATIC_DRAW);
    var vertexColorLocation = 1;
    gl.vertexAttribPointer(vertexColorLocation, 3, gl.FLOAT, false, 0, 0);
    gl.enableVertexAttribArray(vertexColorLocation);

    gl.drawArrays(gl.LINES,0,xAxisVertices.length/3);

    gl.bindBuffer(gl.ARRAY_BUFFER, axisVerticeBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, yAxisVertices, gl.STATIC_DRAW);
    gl.vertexAttribPointer(vertexPosLocation, 3, gl.FLOAT, false, 0, 0);
    gl.enableVertexAttribArray(vertexPosLocation);

    gl.bindBuffer(gl.ARRAY_BUFFER, axisColorBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, yAxisVerticesColor, gl.STATIC_DRAW);
    gl.vertexAttribPointer(vertexColorLocation, 3, gl.FLOAT, false, 0, 0);
    gl.enableVertexAttribArray(vertexColorLocation);

    gl.drawArrays(gl.LINES,0,xAxisVertices.length/3);


    gl.bindBuffer(gl.ARRAY_BUFFER, axisVerticeBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, zAxisVertices, gl.STATIC_DRAW);
    gl.vertexAttribPointer(vertexPosLocation, 3, gl.FLOAT, false, 0, 0);
    gl.enableVertexAttribArray(vertexPosLocation);

    gl.bindBuffer(gl.ARRAY_BUFFER, axisColorBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, zAxisVerticesColor, gl.STATIC_DRAW);
    gl.vertexAttribPointer(vertexColorLocation, 3, gl.FLOAT, false, 0, 0);
    gl.enableVertexAttribArray(vertexColorLocation);

    gl.drawArrays(gl.LINES,0,xAxisVertices.length/3);

  //  gl.deleteProgram(program);
}
function drawSlicingPlane() {
   
    MaxEdgeSize = volSizeX > volSizeY ? volSizeX : volSizeY;
    MaxEdgeSize = MaxEdgeSize > volSizeZ ? MaxEdgeSize : volSizeZ;

    var width = volSizeX / MaxEdgeSize * sliceX;
    var height = volSizeY / MaxEdgeSize * sliceY;
    var depth = volSizeZ / MaxEdgeSize * sliceZ;

    var ox = -0.5 + volSizeX / MaxEdgeSize * sliceX_min;
    var oy = -0.5 + volSizeY / MaxEdgeSize * sliceY_min;
    var oz = -0.5 + volSizeZ / MaxEdgeSize * sliceZ_min;

    var tx = -0.5 + width;
    var ty = -0.5 + height;
    var tz = -0.5 + depth;

    yOzMinSliceVertex = new Float32Array([
        ox , oy , oz , 1.0,
        ox , oy , tz , 1.0,
        ox , oy , oz , 1.0,
        ox , ty , oz , 1.0,
        ox , ty , oz , 1.0,
        ox , ty , tz , 1.0, 
        ox , ty , tz , 1.0, 
        ox , oy , tz , 1.0,
    ]);

    xOzMinSliceVertex = new Float32Array([
        ox , oy , oz , 1.0,
        tx , oy , oz , 1.0,
        ox , oy , oz , 1.0,
        ox , oy , tz , 1.0,
        tx , oy , oz , 1.0,
        tx , oy , tz , 1.0, 
        tx , oy , tz , 1.0, 
        ox , oy , tz , 1.0,
    ]);

    xOyMinSliceVertex = new Float32Array([
        ox , oy , oz , 1.0,
        ox , ty , oz , 1.0,
        ox , oy , oz , 1.0,
        tx , oy , oz , 1.0,
        tx , oy , oz , 1.0,
        tx , ty , oz , 1.0, 
        tx , ty , oz , 1.0, 
        ox , ty , oz , 1.0,
    ]);

   yOzSliceVertex = new Float32Array([
         tx , oy , oz , 1.0,
         tx , ty , oz , 1.0,
         tx , ty , oz , 1.0,
         tx , ty , tz , 1.0,
         tx , ty , tz , 1.0,
         tx , oy , tz , 1.0, 
         tx , oy , tz , 1.0, 
         tx , oy , oz , 1.0,
    ]);
    
    xOzSliceVertex = new Float32Array([
         ox, ty, oz, 1.0,
         tx, ty, oz, 1.0,
         tx, ty, oz, 1.0,
         tx, ty, tz, 1.0,
         tx, ty, tz, 1.0,
         ox, ty, tz, 1.0,
         ox, ty, tz, 1.0,
         ox, ty, oz, 1.0, 
    ]);
    xOySliceVertex = new Float32Array([
       ox, oy, tz,1.0,
       tx, oy, tz,1.0,
       tx, oy, tz,1.0,
       tx, ty, tz,1.0,
       tx, ty, tz,1.0,
       ox, ty, tz,1.0,
       ox, ty, tz,1.0,
       ox, oy, tz,1.0,      
    ])
    

    gl.useProgram(vol_slice_program);
    var u_ctMatrixLoc = gl.getUniformLocation(vol_slice_program, 'ctMatrix');
    var u_sliceIndex = gl.getUniformLocation(vol_slice_program, 'sliceIndex');

    gl.uniformMatrix4fv(u_ctMatrixLoc, false, flatten(ctMatrix));
    gl.uniform1i(u_sliceIndex,0);

    gl.bindBuffer(gl.ARRAY_BUFFER, boundingBoxVerticeBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, yOzSliceVertex, gl.STATIC_DRAW);
    var vertexPosLocation = 0;
    gl.vertexAttribPointer(vertexPosLocation, 4, gl.FLOAT, false, 0, 0);
    gl.enableVertexAttribArray(vertexPosLocation);

    if(sliceX<1.0)gl.drawArrays(gl.LINES,0,yOzSliceVertex.length/4.0);

    gl.uniform1i(u_sliceIndex,1);

    gl.bindBuffer(gl.ARRAY_BUFFER, boundingBoxVerticeBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, xOzSliceVertex, gl.STATIC_DRAW);
    gl.vertexAttribPointer(vertexPosLocation, 4, gl.FLOAT, false, 0, 0);
    gl.enableVertexAttribArray(vertexPosLocation);

    if(sliceY<1.0)gl.drawArrays(gl.LINES,0,yOzSliceVertex.length/4.0);

    gl.uniform1i(u_sliceIndex,2);
    gl.bindBuffer(gl.ARRAY_BUFFER, boundingBoxVerticeBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, xOySliceVertex, gl.STATIC_DRAW);
    gl.vertexAttribPointer(vertexPosLocation, 4, gl.FLOAT, false, 0, 0);
    gl.enableVertexAttribArray(vertexPosLocation);

    if(sliceZ<1.0)gl.drawArrays(gl.LINES,0,yOzSliceVertex.length/4.0);

    gl.uniform1i(u_sliceIndex,0);
    gl.bindBuffer(gl.ARRAY_BUFFER, boundingBoxVerticeBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, yOzMinSliceVertex, gl.STATIC_DRAW);
    gl.vertexAttribPointer(vertexPosLocation, 4, gl.FLOAT, false, 0, 0);
    gl.enableVertexAttribArray(vertexPosLocation);

    if(sliceX_min>0)gl.drawArrays(gl.LINES,0,yOzSliceVertex.length/4.0);

    gl.uniform1i(u_sliceIndex,1);
    gl.bindBuffer(gl.ARRAY_BUFFER, boundingBoxVerticeBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, xOzMinSliceVertex, gl.STATIC_DRAW);
    gl.vertexAttribPointer(vertexPosLocation, 4, gl.FLOAT, false, 0, 0);
    gl.enableVertexAttribArray(vertexPosLocation);

    if(sliceY_min>0)gl.drawArrays(gl.LINES,0,yOzSliceVertex.length/4.0);

    gl.uniform1i(u_sliceIndex,2);
    gl.bindBuffer(gl.ARRAY_BUFFER, boundingBoxVerticeBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, xOyMinSliceVertex, gl.STATIC_DRAW);
    gl.vertexAttribPointer(vertexPosLocation, 4, gl.FLOAT, false, 0, 0);
    gl.enableVertexAttribArray(vertexPosLocation);

    if(sliceZ_min>0)gl.drawArrays(gl.LINES,0,yOzSliceVertex.length/4.0);
  
    
 
    sliceBoundaryVertice = null;
    yOzSliceVertex = null;
    xOzSliceVertex = null;
    xOySliceVertex = null;
    yOzMinSliceVertex = null;
    xOzMinSliceVertex = null;
    xOyMinSliceVertex = null;
}
function glDrawVolume() {

  //  LoadData();
  
    //  drawViewPort();
    if(START==0){
        LoadVolumeData();
        START = 1;
    }
    if(IsOrthogonal&&scale_cof>5.0)scale_cof =5.0;  
   // console.log(updateVolumeView);
   if( drawVolume==0){
        drawViewPort();
   }
   
    if(updateVolumeView ==1){

        updateTransferFuncArray();
        var width = volSizeX / MaxEdgeSize;
        var height = volSizeY / MaxEdgeSize;
        var depth = volSizeZ / MaxEdgeSize;
    
        var bOx = -0.45; 

        vertices1 = null;
        boundingBoxVertices = null;
        var ox = m_volOrigin[0];
        var oy = m_volOrigin[1];
        var oz = m_volOrigin[2];
   
        vertices1 = new Float32Array([-0.5, -0.5, -0.5 + depth, 1.0, 
            -0.5, -0.5 + height,  -0.5+ depth, 1.0, 
            -0.5 + width, -0.5 + height,  -0.5 + depth, 1.0,
            -0.5 + width, -0.5,  -0.5+ depth, 1.0, 
            -0.5, -0.5, -0.5, 1.0, 
            -0.5, -0.5 + height,  -0.5, 1.0, 
            -0.5 + width, -0.5 + height,  -0.5, 1.0,
            -0.5 + width, -0.5,  -0.5, 1.0, ]);
    
        for(var j = 0;j < 3;j++){  
             m_volCenter[j] = 0.0;
            for(var i = 0;i<vertices1.length;i+=4)m_volCenter[j]+=vertices1[i+j]; 
             m_volCenter[j]/=8.0; 
         }  
    

 
    //   gl.generateMipmap(gl.TEXTURE_3D);
    
        gl.deleteTexture(transferFuncTexture);
        transferFuncTexture = gl.createTexture();
        gl.activeTexture(gl.TEXTURE2);
        gl.bindTexture(gl.TEXTURE_2D, transferFuncTexture);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

        gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, transferFuncRangel/2, 1);   
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, transferFuncRangel/2, 1,gl.RGBA, gl.FLOAT, transferFunc_ColorArray);
   //    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, transferFuncRangel/2, 1, 0, gl.RGBA, gl.FLOAT, transferFunc_ColorArray);
  

   
         // load transformation matrix

        scale_Matrix = scalem(scale_cof, scale_cof, scale_cof);
    
        var translate_Matrix = translate(-m_volCenter[0],-m_volCenter[1],-m_volCenter[2]);
        m_inc = build_rotmatrix(m_curquat);
        m_inc = mult(m_inc,translate_Matrix);

        translate_Matrix = translate(translateX,translateY,0);
        m_inc = mult(translate_Matrix,m_inc);
        // axis_mvMatrix = mat4();
        axis_mvMatrix = mult(translate_Matrix,m_inc);
        trans_Matrix = mult(translate_Matrix, m_inc);
   
        m_inc = mult(scale_Matrix, m_inc);
        if (IsOrthogonal == 0) {
            lookatMatrix = lookAt(eye_pos, eye_at, eye_up);
            m_inc = mult(lookatMatrix, m_inc);
            axis_mvMatrix = mult(lookatMatrix, axis_mvMatrix);
            projMatrix = perspective(60, 1.0, 0.1, 20);
            ctMatrix = mult(perspective(60, 1.0, 0.1, 20), m_inc);
        } else {
            translate_Matrix = translate(0.0,0.0,-9.0);
            trans_Matrix = mult(translate_Matrix, trans_Matrix);
            m_inc = mult(translate_Matrix,m_inc);
            axis_mvMatrix = mult(translate_Matrix, axis_mvMatrix);
            lookatMatrix = mat4();
            ctMatrix = mult(ortho(-1, 1, -1, 1, -2.0,20.0), m_inc);
            projMatrix = ortho(-1, 1, -1, 1, -2.0, 20.0);
        }

        inverse_MVmatrx = inverse(m_inc);
        textureMatrix = mult(scalem(1.0/width,1.0/height,1.0/depth),translate(0.5,0.5,0.5));
        textureMatrix = mult(textureMatrix,inverse_MVmatrx);


        gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,null);
        gl.clearColor(1.0, 1.0, 1.0, 1.0);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
         
        
        // drawViewPort();
        gl.depthMask(true);
    
        var X = parseFloat(sliceX_min)+ parseFloat(sliceX);
        var Y = parseFloat(sliceY_min)+ parseFloat(sliceY);
        var Z = parseFloat(sliceZ_min)+ parseFloat(sliceZ);
        if (drawVolume) {
            if(showAxis)drawAxis();
            if ((sliceX < 1.0 || sliceY < 1.0 || sliceZ < 1.0||sliceX_min>0.0||sliceY_min>0.0||sliceZ_min>0.0)&&sliceX_min<sliceX&&sliceY_min<sliceY&&sliceZ_min<=sliceZ) drawSlicingPlane();   
        }
    
     // initiate shader...

       gl.useProgram(backface_program);

       var u_ctMatrixLoc = gl.getUniformLocation(backface_program, 'ctMatrix');
       gl.uniformMatrix4fv(u_ctMatrixLoc, false, flatten(ctMatrix));
    
     //init Vertex Array
       vertexArray = gl.createVertexArray();
       gl.bindVertexArray(vertexArray);

       gl.bindBuffer(gl.ARRAY_BUFFER, verticePosBuffer);
       gl.bufferData(gl.ARRAY_BUFFER, vertices1, gl.STATIC_DRAW);

       var vertexPosLocation = 0;
       gl.vertexAttribPointer(vertexPosLocation, 4, gl.FLOAT, false, 0, 0);
       gl.enableVertexAttribArray(vertexPosLocation);

       gl.bindBuffer(gl.ARRAY_BUFFER, verticeTexCordBuffer);
       var vertexTexCordLocation = 1;
       gl.vertexAttribPointer(vertexTexCordLocation, 3, gl.FLOAT, false, 0, 0);
       gl.enableVertexAttribArray(vertexTexCordLocation);

       gl.bindVertexArray(null);
  //     gl.deleteProgram(program);

       //render front face
       gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, frameBuffer);

  
       gl.enable(gl.DEPTH_TEST);
       gl.frontFace(gl.CCW);
       gl.enable(gl.CULL_FACE);
    
       gl.cullFace(gl.BACK);

       gl.clearColor(1.0, 1.0, 1.0, 0.9);
       gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

       gl.bindVertexArray(vertexArray);

       gl.viewport(0, 0, canvas.width, canvas.height);
       gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, verticeIndexBuffer);
       gl.drawElements(gl.TRIANGLES, vertices_index.length, gl.UNSIGNED_SHORT, 0);

       gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);

       //   render  back face
      
       gl.useProgram(vol_program);

    //  load transformation matrix   
       var transferFuncRangeLoc = gl.getUniformLocation(vol_program, 'tf_range');
       gl.uniform1f(transferFuncRangeLoc, transferFuncRange);
       var  u_ctMatrixLoc = gl.getUniformLocation(vol_program, 'ctMatrix');
       gl.uniformMatrix4fv(u_ctMatrixLoc, false, flatten(ctMatrix));
       var u_projMatrtixLoc = gl.getUniformLocation(vol_program,'projectMatrix');
       gl.uniformMatrix4fv(u_projMatrtixLoc,false,flatten(projMatrix));
       var u_inverseMVmatrix = gl.getUniformLocation(vol_program, 'inverseMVmatrix');
       gl.uniformMatrix4fv(u_inverseMVmatrix, false, flatten(inverse_MVmatrx));

    //  load texture     
       var backFaceTextureLocation = gl.getUniformLocation(vol_program, 'backFaceTexture');
       var depthTextureLocation = gl.getUniformLocation(vol_program, 'depthTexture');
       var volumeTexLocation = gl.getUniformLocation(vol_program, 'volumeTexture');
       var transferFuncLocation = gl.getUniformLocation(vol_program, 'transferFunc');
       var ambientLocation = gl.getUniformLocation(vol_program, 'ambient_density');
       var diffuseLocation = gl.getUniformLocation(vol_program, 'diffuse_density');
       var shinessLocation = gl.getUniformLocation(vol_program, 'shiness_density');
       var specularLocation = gl.getUniformLocation(vol_program, 'specular_density');
       var sampleRateLocation = gl.getUniformLocation(vol_program, 'sampleRate');
       var refsampleRateLocation = gl.getUniformLocation(vol_program, 'refSampleRate');
       var contrastLocation = gl.getUniformLocation(vol_program, 'constrast_ratio');
       var sliceXLocation = gl.getUniformLocation(vol_program, 'slice_X');
       var sliceYLocation = gl.getUniformLocation(vol_program, 'slice_Y');
       var sliceZLocation = gl.getUniformLocation(vol_program, 'slice_Z');
       var sliceX_minLocation = gl.getUniformLocation(vol_program, 'slice_X_min');
       var sliceY_minLocation = gl.getUniformLocation(vol_program, 'slice_Y_min');
       var sliceZ_minLocation = gl.getUniformLocation(vol_program, 'slice_Z_min');

       var IsOrthogonalLocation = gl.getUniformLocation(vol_program, 'IsOrthogonal');
       var volSizeXLocation = gl.getUniformLocation(vol_program, 'volSizeX');
       var volSizeYLocation = gl.getUniformLocation(vol_program, 'volSizeY');
       var volSizeZLocation = gl.getUniformLocation(vol_program, 'volSizeZ');
    var viewportSizeLocation = gl.getUniformLocation(vol_program, 'viewportSize');

       gl.uniform1f(sliceXLocation, sliceX);
       gl.uniform1f(sliceYLocation, sliceY);
       gl.uniform1f(sliceZLocation, sliceZ);
       gl.uniform1f(sliceX_minLocation, sliceX_min);
       gl.uniform1f(sliceY_minLocation, sliceY_min);
       gl.uniform1f(sliceZ_minLocation, sliceZ_min);
       gl.uniform1f(ambientLocation, ambient);
       gl.uniform1f(diffuseLocation, diffuse);
       gl.uniform1f(shinessLocation, shiness);
       gl.uniform1f(sampleRateLocation, sampleRate);
       gl.uniform1f(refsampleRateLocation, refSampleRate);
       gl.uniform1f(specularLocation, specular);
       gl.uniform1f(contrastLocation, contrast);
       gl.uniform1i(IsOrthogonalLocation, IsOrthogonal);
       gl.uniform1f(volSizeXLocation, volSizeX);
       gl.uniform1f(volSizeYLocation, volSizeY);
       gl.uniform1f(volSizeZLocation, volSizeZ);
    gl.uniform2f(viewportSizeLocation, canvas.width, canvas.height);

       gl.activeTexture(gl.TEXTURE0);
       gl.bindTexture(gl.TEXTURE_2D, backFaceTexture);
       gl.uniform1i(backFaceTextureLocation, 0);

       gl.activeTexture(gl.TEXTURE1);
       gl.bindTexture(gl.TEXTURE_3D, volumeTexture);
       gl.uniform1i(volumeTexLocation, 1);

       gl.activeTexture(gl.TEXTURE2);
       gl.bindTexture(gl.TEXTURE_2D, transferFuncTexture);
       gl.uniform1i(transferFuncLocation, 2);

       gl.activeTexture(gl.TEXTURE3);
       gl.bindTexture(gl.TEXTURE_2D, depthTexture);
       gl.uniform1i(depthTextureLocation, 3);

       gl.bindVertexArray(vertexArray);
    
    
   
       gl.enable(gl.DEPTH_TEST);
       gl.frontFace(gl.CCW);
       gl.enable(gl.CULL_FACE);
       gl.enable(gl.BLEND);
       gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
       gl.depthMask(true); 

  
      gl.cullFace(gl.FRONT);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, verticeIndexBuffer);
      if(drawVolume)gl.drawElements(gl.TRIANGLES, vertices_index.length, gl.UNSIGNED_SHORT, 0);
    
   

    
      gl.depthMask(true);
      gl.enable(gl.DEPTH_TEST);
      gl.enable(gl.BLEND);      
    
     
      updateVolumeView = 0;
    }   

    requestAnimationFrame(glDrawVolume);   
        
   
}

function saveTransferFunction() {
    var colorNodesData = [];
    for (var i = 0; i < colorPickerNodes.length; i++) {
        var node = colorPickerNodes[i];
        var rgb = d3.rgb(node.color);
        colorNodesData.push({
            r: rgb.r,
            g: rgb.g,
            b: rgb.b,
            cx: parseFloat(node.cx),
            // Keep a css color string for better forward/backward compatibility.
            color: rgb.toString()
        });
    }

    var opacityNodesData = [];
    for (var i = 0; i < opacityNodes.length; i++) {
        var node = opacityNodes[i];
        opacityNodesData.push({
            opacity: parseFloat(node.opacity),
            cx: parseFloat(node.cx),
            cy: parseFloat(node.cy)
        });
    }

    var tfData = {
        colorNodes: colorNodesData,
        opacityNodes: opacityNodesData
    };

    var blob = new Blob([JSON.stringify(tfData, null, 2)], {type: "application/json"});
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = "transferfunction.json";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}

function loadTransferFunction(input) {
    var file = input.files[0];
    if (!file) return;

    var reader = new FileReader();
    reader.onload = function(e) {
        try {
            var tfData = JSON.parse(e.target.result);
            var hasLoadedNodes = false;

            if (tfData.colorNodes && tfData.colorNodes.length > 0) {
                colorPickerNodes.splice(0, colorPickerNodes.length);
                channel_svg.selectAll("circle").remove();

                for (var i = 0; i < tfData.colorNodes.length; i++) {
                    var nodeData = tfData.colorNodes[i];
                    var cx = parseFloat(nodeData.cx);
                    if (isNaN(cx)) {
                        continue;
                    }

                    // Compatible with both legacy {r,g,b} and string-based color formats.
                    var color = null;
                    if (nodeData.r !== undefined && nodeData.g !== undefined && nodeData.b !== undefined) {
                        color = d3.rgb(parseFloat(nodeData.r), parseFloat(nodeData.g), parseFloat(nodeData.b));
                    } else if (nodeData.color !== undefined) {
                        color = d3.rgb(nodeData.color);
                    } else {
                        color = d3.rgb(255, 255, 255);
                    }

                    var nodes = {
                        color: color,
                        cx: cx
                    };
                    colorPickerNodes.push(nodes);
                    channel_svg.append("circle")
                        .attr("cx", cx)
                        .attr("cy", channel_canvas_height / 2)
                        .attr("r", circle_ridius)
                        .style("fill", nodes.color)
                        .style("stroke", "black")
                        .style("stroke-width", "2px");
                }

                colorPickerNodes.sort(function(x, y) {
                    return x.cx - y.cx;
                });

                var colorCircles = channel_svg.selectAll("circle").on("dblclick", doubleclick).on('mouseover', function() {
                    currentObject = d3.select(this).style("stroke", "black").style("stroke-width", "4px");
                    var value = currentObject.attr('cx');
                    if (value <= (circle_ridius + stroke_width)) value = 0;
                    else if (value >= (width - circle_ridius - circle_ridius)) value = 255;
                    else {
                        value = value / width;
                        var temp = parseInt(value * 255 * 10);
                        value = temp / 10.0;
                    }
                    node_tooltip.style('visibility', 'visible').text(value).style('top', (event.pageY - 10) + 'px').style('left', (event.pageX + 10) + 'px');
                }).on('mouseout', function() {
                    d3.select(this).style("stroke", "black").style("stroke-width", "2px");
                    node_tooltip.style('visibility', 'hidden');
                    currentObject = null;
                });
                colorCircles.call(d3.behavior.drag().on("drag", dragged));

                if (colorPickerNodes.length >= 2) {
                    constructColorArray();
                    channel_canvas.each(render);
                    hasLoadedNodes = true;
                }
            }

            if (tfData.opacityNodes && tfData.opacityNodes.length > 0) {
                opacityNodes.splice(0, opacityNodes.length);
                svg3.selectAll("circle").remove();
                svg3.selectAll("path").remove();

                for (var i = 0; i < tfData.opacityNodes.length; i++) {
                    var nodeData = tfData.opacityNodes[i];
                    var opacity = parseFloat(nodeData.opacity);
                    var cx = parseFloat(nodeData.cx);
                    var cy = parseFloat(nodeData.cy);
                    if (isNaN(opacity) || isNaN(cx) || isNaN(cy)) {
                        continue;
                    }

                    var node_opacity = {
                        opacity: opacity,
                        cx: cx,
                        cy: cy
                    };
                    opacityNodes.push(node_opacity);
                    svg3.append("circle")
                        .attr("cx", cx)
                        .attr("cy", cy)
                        .attr("r", circle_ridius)
                        .style("fill", "white")
                        .style("stroke", "black")
                        .style("stroke-width", "2px");
                }

                opacityNodes.sort(function(x, y) {
                    return x.cx - y.cx;
                });

                var opacityCircles = svg3.selectAll("circle").call(d3.behavior.drag().on("drag", dragOnSvg3)).on("mouseover", function() {
                    currentObject = d3.select(this).style("stroke", "black").style("stroke-width", "4px");
                    var value = currentObject.attr('cy');
                    if (value >= (svg3_height - circle_ridius - stroke_width - shadow_range)) value = 0.0;
                    else if (value <= (circle_ridius + stroke_width + shadow_range)) value = 1.0;
                    else value = 1.0 - value / svg3_height;
                    var temp = parseInt(value * 100);
                    value = parseFloat(temp / 100.0);
                    node_tooltip.style('visibility', 'visible').text(value).style('top', (event.pageY - 10) + 'px').style('left', (event.pageX + 10) + 'px');
                }).on("mouseout", function() {
                    d3.select(this).style("stroke", "black").style("stroke-width", "2px");
                    currentObject = null;
                    node_tooltip.style('visibility', 'hidden');
                });

                svg3.append("path")
                    .attr("d", lineFunc(opacityNodes))
                    .attr("stroke", "black")
                    .attr("stroke-width", 2)
                    .attr("fill", "none");

                if (opacityNodes.length >= 2) {
                    constructOpacityArray();
                    hasLoadedNodes = true;
                }
            }

            if (!hasLoadedNodes) {
                throw new Error("No valid TF nodes found in JSON");
            }

            updateTransferFuncArray();
            updateVolumeView = 1;
            if (channel_canvas) channel_canvas.each(render);

            alert("Transfer Function loaded successfully!");
        } catch (err) {
            alert("Error loading Transfer Function: " + err.message);
        }
    };
    reader.readAsText(file);
    input.value = "";
}

function saveViewport() {
    var viewportData = {
        version: 1,
        projectionMode: IsOrthogonal === 1 ? "orthogonal" : "perspective",
        isOrthogonal: IsOrthogonal === 1 ? 1 : 0,
        translateX: parseFloat(translateX),
        translateY: parseFloat(translateY),
        scale: parseFloat(scale_cof),
        rotationQuaternion: Array.isArray(m_curquat) ? m_curquat.slice(0, 4) : [0, 0, 0, 1]
    };

    var blob = new Blob([JSON.stringify(viewportData, null, 2)], {type: "application/json"});
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = "viewport.json";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}

function loadViewport(input) {
    var file = input.files[0];
    if (!file) return;

    var reader = new FileReader();
    reader.onload = function(e) {
        try {
            var viewportData = JSON.parse(e.target.result);

            var quat = viewportData.rotationQuaternion;
            if (!Array.isArray(quat) || quat.length < 4) {
                throw new Error("Invalid rotation quaternion");
            }

            var nextTranslateX = parseFloat(viewportData.translateX);
            var nextTranslateY = parseFloat(viewportData.translateY);
            var nextScale = parseFloat(viewportData.scale);
            var nextIsOrthogonal = parseInt(viewportData.isOrthogonal);

            if (isNaN(nextTranslateX) || isNaN(nextTranslateY) || isNaN(nextScale)) {
                throw new Error("Invalid viewport numeric fields");
            }

            if (isNaN(nextIsOrthogonal)) {
                nextIsOrthogonal = viewportData.projectionMode === "orthogonal" ? 1 : 0;
            }
            nextIsOrthogonal = nextIsOrthogonal === 1 ? 1 : 0;

            // Clamp to current UI slider constraints.
            nextTranslateX = Math.max(-0.5, Math.min(0.5, nextTranslateX));
            nextTranslateY = Math.max(-0.5, Math.min(0.5, nextTranslateY));
            nextScale = Math.max(0.5, Math.min(5.0, nextScale));

            m_curquat = [
                parseFloat(quat[0]),
                parseFloat(quat[1]),
                parseFloat(quat[2]),
                parseFloat(quat[3])
            ];
            if (isNaN(m_curquat[0]) || isNaN(m_curquat[1]) || isNaN(m_curquat[2]) || isNaN(m_curquat[3])) {
                throw new Error("Quaternion has non-numeric values");
            }

            translateX = nextTranslateX;
            translateY = nextTranslateY;
            scale_cof = nextScale;
            IsOrthogonal = nextIsOrthogonal;

            document.getElementById("slider_translateX").value = translateX;
            document.getElementById("slider_translateY").value = translateY;
            document.getElementById("slider_scale").value = scale_cof;
            document.getElementById("item1").checked = IsOrthogonal === 1;
            document.getElementById("item2").checked = IsOrthogonal === 0;

            updateVolumeView = 1;
            updateSurfaceView = 1;

            alert("Viewport loaded successfully!");
        } catch (err) {
            alert("Error loading Viewport: " + err.message);
        }
    };
    reader.readAsText(file);
    input.value = "";
}

function saveVolumeImage() {
    if (!canvas || !gl) {
        alert("Canvas/WebGL is not ready.");
        return;
    }

    var filename = "volume_render_" + Date.now() + ".png";
    var prevWidth = canvas.width;
    var prevHeight = canvas.height;

    var maxTexture = gl.getParameter(gl.MAX_TEXTURE_SIZE) || prevWidth;
    var maxRenderBuffer = gl.getParameter(gl.MAX_RENDERBUFFER_SIZE) || prevWidth;
    var maxTarget = Math.min(maxTexture, maxRenderBuffer, 4096);
    var longEdge = Math.max(prevWidth, prevHeight);
    var targetSize = Math.min(maxTarget, Math.max(longEdge, 2048));

    var captureWidth = targetSize;
    var captureHeight = targetSize;

    function reallocateOffscreenTargets(w, h) {
        if (backFaceTexture) gl.deleteTexture(backFaceTexture);
        gl.activeTexture(gl.TEXTURE0);
        backFaceTexture = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, backFaceTexture);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, w, h);

        if (depthTexture) gl.deleteTexture(depthTexture);
        gl.activeTexture(gl.TEXTURE3);
        depthTexture = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, depthTexture);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
        gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT16, w, h);

        if (!frameBuffer) frameBuffer = gl.createFramebuffer();
        gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, frameBuffer);
        gl.framebufferTexture2D(gl.DRAW_FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depthTexture, 0);
        gl.framebufferTexture2D(gl.DRAW_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, backFaceTexture, 0);
        gl.drawBuffers([gl.COLOR_ATTACHMENT0]);
        var status = gl.checkFramebufferStatus(gl.DRAW_FRAMEBUFFER);
        gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
        return status == gl.FRAMEBUFFER_COMPLETE;
    }

    function exportCurrentFrame(readW, readH) {
        var pixels = new Uint8Array(readW * readH * 4);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.finish();
        gl.readPixels(0, 0, readW, readH, gl.RGBA, gl.UNSIGNED_BYTE, pixels);

        var exportCanvas = document.createElement("canvas");
        exportCanvas.width = readW;
        exportCanvas.height = readH;
        var exportCtx = exportCanvas.getContext("2d");
        var imageData = exportCtx.createImageData(readW, readH);
        var dst = imageData.data;

        for (var y = 0; y < readH; y++) {
            var srcRow = readH - 1 - y;
            for (var x = 0; x < readW; x++) {
                var si = (srcRow * readW + x) * 4;
                var di = (y * readW + x) * 4;
                var a = pixels[si + 3] / 255.0;
                dst[di + 0] = Math.round(pixels[si + 0] * a + 255 * (1.0 - a));
                dst[di + 1] = Math.round(pixels[si + 1] * a + 255 * (1.0 - a));
                dst[di + 2] = Math.round(pixels[si + 2] * a + 255 * (1.0 - a));
                dst[di + 3] = 255;
            }
        }

        exportCtx.putImageData(imageData, 0, 0);

        if (exportCanvas.toBlob) {
            exportCanvas.toBlob(function(blob) {
                if (!blob) {
                    alert("Failed to export image.");
                    return;
                }
                var url = URL.createObjectURL(blob);
                var a = document.createElement("a");
                a.href = url;
                a.download = filename;
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                URL.revokeObjectURL(url);
            }, "image/png");
            return;
        }

        var a = document.createElement("a");
        a.href = exportCanvas.toDataURL("image/png");
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
    }

    function restoreRenderSize() {
        canvas.width = prevWidth;
        canvas.height = prevHeight;
        reallocateOffscreenTargets(prevWidth, prevHeight);
        updateVolumeView = 1;
    }

    if (captureWidth === prevWidth && captureHeight === prevHeight) {
        exportCurrentFrame(prevWidth, prevHeight);
        return;
    }

    canvas.width = captureWidth;
    canvas.height = captureHeight;
    if (!reallocateOffscreenTargets(captureWidth, captureHeight)) {
        restoreRenderSize();
        alert("High-resolution export is not supported on this GPU. Exported current resolution instead.");
        exportCurrentFrame(prevWidth, prevHeight);
        return;
    }

    updateVolumeView = 1;
    requestAnimationFrame(function() {
        requestAnimationFrame(function() {
            exportCurrentFrame(captureWidth, captureHeight);
            restoreRenderSize();
        });
    });
}

function main() {

    console.log("main is called");
    canvas = document.getElementById('webgl_volume');
    if (!canvas) {
        console.error("Volume canvas '#webgl_volume' not found.");
        return;
    }

    // Use a higher internal render size than CSS size for sharper volume output.
    var renderScale = Math.min(window.devicePixelRatio || 1, 1.6);
    var baseSize = Math.max(512, Math.floor(canvas.clientWidth || 512));
    var targetSize = Math.min(1024, Math.floor(baseSize * renderScale));
    canvas.width = targetSize;
    canvas.height = targetSize;

    $("#data").on('change', LoadVolumeData);
    gl = canvas.getContext('webgl2', {
        antialias: true,
        preserveDrawingBuffer: true
    });
    if (!gl) {
        console.error("WebGL2 is not available in this browser/environment.");
        return;
    }
   

    initializeColorPicker();
    draw_panel();

    volumeSetupRC();
    interfaceParaInitialization();
    // draw volume 
   
    glDrawVolume();
    
  
    initHelp();
 //   LoadVolumeData();

}



