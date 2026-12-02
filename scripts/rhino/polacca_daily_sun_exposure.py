# -*- coding: utf-8 -*-
"""
POLACCA | DAILY DIRECT SUN HOURS | v2
v2 changes: time window (whole day / morning / afternoon / custom), sample
height above ground, cell-scale (smoothed) normals for the self-shading test,
and a legend maximum that defaults to the hours of daylight in the window.
Standalone Rhino 7 IronPython / Rhino 8 Python script; no packages required.
Select original terrain mesh/Brep, optional closed boundary and opaque blockers.
One specified LOCAL calendar day, sampled over 00:00-24:00 at interval midpoints.
Default interval 10 minutes. Counts unblocked direct sunlight in HOURS.
No cosine weighting: duration is not irradiance, lux or kWh/m2.
No weather, diffuse sky, reflections, refraction or translucent vegetation.
Solar position uses NOAA fractional-year equations (see solar function).
Terrain and buildings outside the boundary cast shadows if selected.
Use correct model units, Z-up and true north. Polacca coordinates are approximate.

Outputs: colour-banded MESHES plus English text legend, one analysis layer.
Original Turbo palette retained; 0 hours = purple/blue, high hours = red.
Legend maximum defaults to 16 h (editable); use SAME maximum across dates.
Values exceeding the legend maximum are colour-clipped and reported.
Exact sampled hours retained as per-cell JSON user text on colour-band meshes.
Plan = flat map above all selected geometry; Draped = shared terrain nodes.
Cells with missing terrain corners are omitted (NoData), never filled.
Grid is anchored at model XY zero so equal spacing aligns successive runs.
Smaller cells refine sampling, not source geometry accuracy.
Original objects are hidden only after successful output; geometry is unchanged.
Esc cancels calculations. Results use local face normals and raw geometry,
not smoothed incidence normals. Scanned plants/buildings are not bare earth.
"""
from __future__ import division, print_function
import math
import datetime
import calendar
import json

try:
    import Rhino
    import Rhino.Geometry as rg
    import rhinoscriptsyntax as rs
    import scriptcontext as sc
    from System.Drawing import Color
    IN_RHINO = True
except ImportError:
    IN_RHINO = False

RAMP = [(0.0,(55,45,150)),(.1,(60,90,215)),(.2,(55,145,245)),
        (.31,(30,195,225)),(.42,(40,230,160)),(.52,(115,250,95)),
        (.62,(185,240,55)),(.72,(240,205,50)),(.82,(250,145,40)),
        (.91,(225,75,20)),(1.,(165,15,15))]
SHADE = (115,120,130)


def solar(date, hour, latitude, longitude, utc_offset, north=0.0):
    """Local CLOCK hour; east longitude positive; north clockwise from +Y.
    Returns world unit sun vector (towards sun), altitude, azimuth, solar noon.
    Pure Python, also usable outside Rhino for validation.
    """
    g = 2*math.pi/(366 if calendar.isleap(date.year) else 365)*(
        date.timetuple().tm_yday-1+(hour-12)/24)
    eq = 229.18*(.000075+.001868*math.cos(g)-.032077*math.sin(g)
                -.014615*math.cos(2*g)-.040849*math.sin(2*g))
    dec = (.006918-.399912*math.cos(g)+.070257*math.sin(g)
           -.006758*math.cos(2*g)+.000907*math.sin(2*g)
           -.002697*math.cos(3*g)+.00148*math.sin(3*g))
    h = math.radians(((hour*60+eq+4*longitude-60*utc_offset)/4)%360-180)
    lat = math.radians(latitude)
    e = -math.cos(dec)*math.sin(h)
    n = math.cos(lat)*math.sin(dec)-math.sin(lat)*math.cos(dec)*math.cos(h)
    u = math.sin(lat)*math.sin(dec)+math.cos(lat)*math.cos(dec)*math.cos(h)
    t = math.radians(north)
    return ((e*math.cos(t)+n*math.sin(t), -e*math.sin(t)+n*math.cos(t), u),
            math.degrees(math.asin(max(-1,min(1,u)))),
            math.degrees(math.atan2(e,n))%360,
            (720-4*longitude-eq+60*utc_offset)/60)


def rgb(v):
    v = max(0,min(1,v))
    for i in range(1,len(RAMP)):
        b, c1 = RAMP[i]
        a, c0 = RAMP[i-1]
        if v <= b:
            t = (v-a)/(b-a)
            return tuple(int(round(c0[j]+t*(c1[j]-c0[j]))) for j in range(3))
    return RAMP[-1][1]


def clock(h):
    minutes = int(round(h*60))
    if minutes == 1440: return '24:00'
    minutes %= 1440
    return '{:02d}:{:02d}'.format(minutes//60,minutes%60)


def ask_time(label, default):
    while True:
        s = rs.GetString(label+' local clock time HH:MM',default)
        if s is None: raise RuntimeError('Cancelled')
        try:
            p = s.split(':')
            h,m = int(p[0]),int(p[1])
            if len(p)==2 and 0<=h<24 and 0<=m<60: return h+m/60
        except (ValueError, IndexError): pass
        print('Enter a valid time, e.g. 09:00.')


def ask_real(label, default, low, high):
    v = rs.GetReal(label,default,low,high)
    if v is None: raise RuntimeError('Cancelled')
    return v


def mesh_objects(ids):
    combined = rg.Mesh()
    for oid in ids:
        geo = rs.coercegeometry(oid)
        if isinstance(geo,rg.Mesh): combined.Append(geo)
        else:
            brep = rs.coercebrep(oid)
            if brep is None: raise RuntimeError('Object cannot be converted to Brep.')
            pieces = rg.Mesh.CreateFromBrep(brep,rg.MeshingParameters.QualityRenderMesh)
            if not pieces: raise RuntimeError('Surface meshing failed.')
            for m in pieces: combined.Append(m)
    combined.Faces.ConvertQuadsToTriangles()
    combined.FaceNormals.ComputeFaceNormals()
    combined.Normals.ComputeNormals()
    combined.Compact()
    if not combined.IsValid: raise RuntimeError('Invalid input mesh. Repair it first.')
    return combined


def new_layer(name, parent=None, visible=True):
    layer = Rhino.DocObjects.Layer()
    layer.Name = name
    if parent is not None: layer.ParentLayerId = sc.doc.Layers[parent].Id
    layer.IsVisible = visible
    index = sc.doc.Layers.Add(layer)
    if index < 0: raise RuntimeError('Could not create output layer.')
    return index


def attrs(layer, name, metadata=None):
    a = Rhino.DocObjects.ObjectAttributes()
    a.LayerIndex = layer
    a.Name = name
    if metadata: a.SetUserString('SunAnalysis',json.dumps(metadata,sort_keys=True))
    return a


def quad(mesh, points, color):
    k = mesh.Vertices.Count
    for pt in points:
        mesh.Vertices.Add(pt)
        # Colours are assigned after mesh construction by add_colored_mesh.
    mesh.Faces.AddFace(k,k+1,k+2)
    mesh.Faces.AddFace(k,k+2,k+3)


MATERIAL_CACHE = {}


def add_colored_mesh(mesh, col, layer, name, metadata=None):
    # Object colour + matching material provide independent display routes.
    # Write vertex colours only AFTER all geometry has been constructed.
    color = Color.FromArgb(*col)
    mesh.VertexColors.Clear()
    mesh.VertexColors.CreateMonotoneMesh(color)
    if mesh.VertexColors.Count != mesh.Vertices.Count:
        raise RuntimeError('Mesh colour count does not match vertex count.')
    mesh.Normals.ComputeNormals()
    a = attrs(layer,name,metadata)
    a.ColorSource = Rhino.DocObjects.ObjectColorSource.ColorFromObject
    a.ObjectColor = color
    if col not in MATERIAL_CACHE:
        material = Rhino.DocObjects.Material()
        material.Name = 'SunAnalysis_RGB_{}_{}_{}'.format(*col)
        material.DiffuseColor = color
        material.EmissionColor = Color.FromArgb(0,0,0)
        material.Transparency = 0.0
        MATERIAL_CACHE[col] = sc.doc.Materials.Add(material)
    a.MaterialSource = Rhino.DocObjects.ObjectMaterialSource.MaterialFromObject
    a.MaterialIndex = MATERIAL_CACHE[col]
    sc.doc.Objects.AddMesh(mesh,a)


def text_label(s, x,y,z,height,layer):
    # Set final geometry height explicitly (avoid inherited annotation scaling).
    plane = rg.Plane(rg.Point3d(x,y,z),rg.Vector3d.ZAxis)
    oid = rs.AddText(s,plane,height)
    if oid:
        rs.ObjectLayer(oid,sc.doc.Layers[layer].FullPath)
        box = rs.BoundingBox(oid)
        if box:
            actual = max(p.Y for p in box)-min(p.Y for p in box)
            if actual>0: rs.ScaleObject(oid,rg.Point3d(x,y,z),(height/actual,)*3)



def fit_gradient(samples):
    """Least-squares local height plane. Returns dz/dx, dz/dy or None."""
    if len(samples)<3: return None
    x=sum(p[0] for p in samples)/len(samples)
    y=sum(p[1] for p in samples)/len(samples)
    z=sum(p[2] for p in samples)/len(samples)
    xx=yy=xy=xz=yz=0.0
    for a,b,c in samples:
        a,b,c=a-x,b-y,c-z
        xx+=a*a; yy+=b*b; xy+=a*b; xz+=a*c; yz+=b*c
    det=xx*yy-xy*xy
    if det<=1e-12*max(xx*yy,1e-30): return None
    return ((xz*yy-yz*xy)/det,(yz*xx-xz*xy)/det)


def mesh_grid(terrain,boundary,x0,y0,x1,y1,step,scale,mode,normal_span_m,plan_z):
    """One cached height for each shared grid node; no extrapolated panels."""
    nx=int(math.ceil((x1-x0)/step)); ny=int(math.ceil((y1-y0)/step))
    tb=terrain.GetBoundingBox(True)
    top=tb.Max.Z+max(step,1/scale)
    offset=max(.025/scale,sc.doc.ModelAbsoluteTolerance*2)
    cache={}; nodes={}; cells={}; skipped=0; fallbacks=0
    def height(x,y):
        key=(x,y)
        if key not in cache:
            t=rg.Intersect.Intersection.MeshRay(terrain,rg.Ray3d(rg.Point3d(x,y,top),rg.Vector3d(0,0,-1)))
            cache[key]=None if t<0 else top-t
        return cache[key]
    def node(i,j):
        if (i,j) not in nodes:
            x=min(x0+i*step,x1); y=min(y0+j*step,y1)
            nodes[(i,j)]=(x,y,height(x,y))
        return nodes[(i,j)]
    print('Sampling mesh heights and local slopes. Esc cancels.')
    for j in range(ny):
        if sc.escape_test(False): raise RuntimeError('Cancelled')
        for i in range(nx):
            xa,xb=min(x0+i*step,x1),min(x0+(i+1)*step,x1)
            ya,yb=min(y0+j*step,y1),min(y0+(j+1)*step,y1)
            x,y=(xa+xb)/2,(ya+yb)/2
            if boundary and boundary.Contains(rg.Point3d(x,y,0),rg.Plane.WorldXY,sc.doc.ModelAbsoluteTolerance)==rg.PointContainment.Outside: continue
            z=height(x,y)
            corners=[node(i,j),node(i+1,j),node(i+1,j+1),node(i,j+1)]
            if z is None or any(c[2] is None for c in corners):
                skipped+=1; continue
            p=rg.Point3d(x,y,z)
            # Grid-scale derivative instead of a single noisy source face.
            if normal_span_m>0:
                radius=normal_span_m/(2*scale)
                samples=[]
                for dx in [-radius,0,radius]:
                    for dy in [-radius,0,radius]:
                        zz=height(x+dx,y+dy)
                        if zz is not None: samples.append((dx,dy,zz-z))
                grad=fit_gradient(samples) if len(samples)==9 else None
                if grad is None: fallbacks+=1
            else: grad=None
            if grad is None:
                grad=fit_gradient([(a-x,b-y,c-z) for a,b,c in corners])
            if grad is None: skipped+=1; continue
            normal=rg.Vector3d(-grad[0],-grad[1],1); normal.Unitize()
            mp=terrain.ClosestMeshPoint(p,0.0)
            if mp is None: skipped+=1; continue
            fn=terrain.FaceNormals[mp.FaceIndex]
            raw=rg.Vector3d(fn.X,fn.Y,fn.Z)
            if raw.Z<0: raw.Reverse()
            if not raw.Unitize(): skipped+=1; continue
            display=[rg.Point3d(a,b,plan_z if mode=='Plan' else c+offset) for a,b,c in corners]
            cells[(i,j)]={'point':p,'normal':normal,'raw_normal':raw,'corners':display,
                          'bounds':(xa,xb,ya,yb),'area':(xb-xa)*(yb-ya)*scale*scale}
    print('Skipped cells (holes / incomplete coverage): {}. Local-slope fallbacks: {}.'.format(skipped,fallbacks))
    return cells,skipped,fallbacks


def grid_options(step_m):
    mode=rs.GetString('Output geometry: Plan for PS / Draped for 3D','Plan',['Plan','Draped'])
    if mode is None: raise RuntimeError('Cancelled')
    span=ask_real('Slope estimation width in METRES; 0 = cell corners only',round(step_m*2,2),0,1000)
    return mode,span


def daily_samples(date,lat,lon,tz,north,minutes,start_h=0.0,end_h=24.0):
    """Midpoint quadrature between start_h and end_h (local clock hours);
    the last interval is shortened so weights sum to the window length.
    Only sun-centre-above-horizon intervals are returned. No refraction.
    """
    if not 0<minutes<=60: raise ValueError('Invalid time step')
    result=[]; start=start_h*60.0; stop=end_h*60.0
    while start<stop-1e-9:
        end=min(start+minutes,stop)
        hour=(start+end)/120.0
        vec,alt,az,noon=solar(date,hour,lat,lon,tz,north)
        if alt>0: result.append((hour,(end-start)/60.0,vec))
        start=end
    return result


def main():
    filt = rs.filter.mesh | rs.filter.surface | rs.filter.polysurface
    ids = rs.GetObjects('Select TERRAIN receivers (include surrounding hills)',filt,preselect=True)
    if not ids: return
    rs.UnselectAllObjects()
    terrain = mesh_objects(ids)
    tb = terrain.GetBoundingBox(True)
    boundary_id = rs.GetObject('Select CLOSED site boundary; Enter = all terrain',rs.filter.curve)
    boundary = None
    if boundary_id:
        boundary = rs.coercecurve(boundary_id).DuplicateCurve()
        if not boundary.IsClosed: raise RuntimeError('Site boundary must be closed.')
        boundary.Transform(rg.Transform.PlanarProjection(rg.Plane.WorldXY))
        bb = boundary.GetBoundingBox(True)
    else: bb = tb
    x0,y0 = max(bb.Min.X,tb.Min.X),max(bb.Min.Y,tb.Min.Y)
    x1,y1 = min(bb.Max.X,tb.Max.X),min(bb.Max.Y,tb.Max.Y)
    if x1<=x0 or y1<=y0: raise RuntimeError('Boundary does not overlap terrain.')
    blockers = rs.GetObjects('Select BUILDINGS / opaque obstructions; Enter = none',filt)
    scene = terrain.DuplicateMesh()
    extra = [i for i in (blockers or []) if i not in ids]
    if extra: scene.Append(mesh_objects(extra))
    while True:
        ds = rs.GetString('Analysis date YYYY-MM-DD',datetime.date.today().isoformat())
        if ds is None: return
        try:
            date = datetime.datetime.strptime(ds,'%Y-%m-%d').date()
            break
        except ValueError: print('Invalid date.')
    lat = ask_real('Latitude (approximate Polacca default)',35.83,-89.9,89.9)
    lon = ask_real('Longitude; WEST is negative',-110.38,-180,180)
    tz = ask_real('UTC offset of entered clock times; MST = -7',-7,-12,14)
    north = ask_real('True north CLOCKWISE from model +Y (0=+Y, 90=+X)',0,-360,360)
    interval = ask_real('Time step in MINUTES (10 default; 5 finer, slower)',10,1,60)
    noon = solar(date,12.0,lat,lon,tz,north)[3]
    window = rs.GetString('Time window','Day',['Day','Morning','Afternoon','Custom'])
    if window is None: return
    if window=='Morning': start_h,end_h = 0.0,noon
    elif window=='Afternoon': start_h,end_h = noon,24.0
    elif window=='Custom':
        start_h = ask_time('Window start',clock(noon-3))
        end_h = ask_time('Window end',clock(noon+3))
        if end_h<=start_h: raise RuntimeError('Window end must be after its start.')
    else: start_h,end_h = 0.0,24.0
    print('Solar noon {} | window {}-{}'.format(clock(noon),clock(start_h),clock(end_h)))
    samples=daily_samples(date,lat,lon,tz,north,interval,start_h,end_h)
    daylight=sum(item[1] for item in samples)
    if daylight<=0: raise RuntimeError('The sun is below the horizon for the whole window.')
    sample_h = ask_real('Sample height above ground in METRES (0.5 = seated person; 0 = ground)',0.5,0,10)
    legend_max = ask_real('Legend maximum HOURS (default = daylight in window; use one value to compare maps)',
                          math.ceil(daylight*2)/2.0,0.5,24)
    scale = Rhino.RhinoMath.UnitScale(sc.doc.ModelUnitSystem,Rhino.UnitSystem.Meters)
    if sc.doc.ModelUnitSystem == getattr(Rhino.UnitSystem, "None"): raise RuntimeError('Set document units before running.')
    default_m = max(.5,max(x1-x0,y1-y0)*scale/160)
    step_m = ask_real('Grid spacing in METRES (smaller = slower; source accuracy unchanged)',round(default_m,2),.05,10000)
    step = step_m/scale
    # Fixed global grid origin: matching grid sizes align across runs.
    x0=math.floor(x0/step)*step; y0=math.floor(y0/step)*step
    x1=math.ceil(x1/step)*step; y1=math.ceil(y1/step)*step
    nx,ny = int(round((x1-x0)/step)),int(round((y1-y0)/step))
    if nx*ny>150000: raise RuntimeError('Grid exceeds 150,000 cells. Increase spacing.')
    eps = max(sc.doc.ModelAbsoluteTolerance*2, .002/scale)
    if eps>step*.1:
        raise RuntimeError('Document tolerance too large for grid. Reduce tolerance or enlarge grid.')
    display_offset = .025/scale
    mode=rs.GetString('Output geometry: Plan for PS / Draped for 3D','Plan',['Plan','Draped'])
    if mode is None: return
    span_m = ask_real('Slope smoothing width in METRES (0 = cell corners, fast; e.g. 2 x grid = smoother, slower)',0,0,1000)
    plan_z=scene.GetBoundingBox(True).Max.Z+1/scale
    cells,skipped,fallbacks=mesh_grid(terrain,boundary,x0,y0,x1,y1,step,scale,mode,span_m,plan_z)
    rows=[(v['point'],v['normal'],v['corners'],v['area'],v['raw_normal']) for key,v in sorted(cells.items())]
    if not rows: raise RuntimeError('No terrain samples inside boundary.')
    totals=[0.0]*len(rows)
    lift=rg.Vector3d(0,0,sample_h/scale)
    print('Daily analysis: {} cells x {} daylight samples. Esc cancels.'.format(len(rows),len(samples)))
    for ti,(hour,weight,vec) in enumerate(samples):
        sun=rg.Vector3d(*vec)
        for k,(p,n,corners,area,raw) in enumerate(rows):
            if k%250==0 and sc.escape_test(False): raise RuntimeError('Cancelled')
            # A sample on the ground uses the cell-scale (smoothed) slope to
            # test self-shading, so single noisy faces do not decide the
            # result. A lifted sample relies on ray casting alone.
            if sample_h>0:
                origin=p+lift+sun*eps
            else:
                dot=n.X*sun.X+n.Y*sun.Y+n.Z*sun.Z
                if dot<=1e-9: continue
                origin=p+n*eps+sun*eps
            distance=rg.Intersect.Intersection.MeshRay(scene,rg.Ray3d(origin,sun))
            if distance<0: totals[k]+=weight
        if ti%6==0 or ti==len(samples)-1:
            print('Progress {}/{} | {}'.format(ti+1,len(samples),clock(hour)))
    total_area=sum(r[3] for r in rows)
    mean=sum(v*r[3] for v,r in zip(totals,rows))/total_area
    clipped=sum(v>legend_max+1e-8 for v in totals)
    run='SunDaily_'+ds+'_'+window+'_'+datetime.datetime.now().strftime('%H%M%S_%f')
    record=sc.doc.BeginUndoRecord('Daily direct sun hours')
    try:
        rs.EnableRedraw(False)
        root=new_layer(run)
        layer=new_layer('Daily_Direct_Sun_Hours',root)
        meta={'date':ds,'latitude':lat,'longitude':lon,'utc_offset':tz,
              'north_clockwise_from_Y':north,'grid_metres':step_m,
              'grid_origin_model_xy':[0,0], 'output_mode':mode,
              'time_step_minutes':interval,
              'window':window,'window_start':clock(start_h),'window_end':clock(end_h),
              'solar_noon':clock(noon),'sample_height_m':sample_h,'slope_smoothing_m':span_m,
              'integration':'midpoint over {}-{}'.format(clock(start_h),clock(end_h)),
              'daylight_sample_hours':daylight,'missing_cells':skipped,
              'legend_max_hours':legend_max,'clipped_cells':clipped,
              'area_weighted_mean_hours':mean,
              'metric':'potential unobstructed direct sun duration, hours; no weather',
              'per_cell_fields':['model_x','model_y','model_z','hours']}
        buckets={}; values={}
        for row,h in zip(rows,totals):
            col=rgb(round(min(1,h/legend_max)*32)/32)
            if col not in buckets:
                buckets[col]=rg.Mesh(); values[col]=[]
            quad(buckets[col],row[2],col)
            values[col].append([row[0].X,row[0].Y,row[0].Z,round(h,6)])
        for col,mesh in buckets.items():
            data=dict(meta); data['cells']=values[col]
            add_colored_mesh(mesh,col,layer,'Daily direct sun | hours',data)
        width=max(x1-x0,y1-y0); font=width*.012
        lx,ly,lz=x1+width*.055,y1,plan_z+display_offset
        w=width*.02
        text_label('Direct Sun Hours | '+ds+' | '+window,lx,ly+3*font,lz,font*1.3,layer)
        text_label('Potential exposure | hours, {}-{}'.format(clock(start_h),clock(end_h)),lx,ly,lz,font,layer)
        for b in range(9):
            fraction=1-b/8.0
            ya=ly-(b+2)*font*2.2
            mesh=rg.Mesh(); col=rgb(fraction)
            quad(mesh,[rg.Point3d(lx,ya,lz),rg.Point3d(lx+w,ya,lz),
                       rg.Point3d(lx+w,ya+font*1.5,lz),rg.Point3d(lx,ya+font*1.5,lz)],col)
            add_colored_mesh(mesh,col,layer,'Legend')
            text_label('{:.1f} h'.format(fraction*legend_max),lx+w*1.4,ya,lz,font,layer)
        notes=['Zero hours = purple | gaps = NoData',
               'Sample step: {:g} min | daylight in window: {:.2f} h'.format(interval,daylight),
               'Sample height {:g} m | slope smoothing {:g} m'.format(sample_h,span_m),
               'Observed range: {:.2f}-{:.2f} h | mean: {:.2f} h'.format(min(totals),max(totals),mean),
               'Grid: {:.2f} m | {} output'.format(step_m,mode),
               'UTC{:+g} | north {:+g} deg from +Y'.format(tz,north),
               'No weather / diffuse light / energy calculation',
               'NoData cells: {} | colour-clipped cells: {}'.format(skipped,clipped)]
        for i,line in enumerate(notes):
            text_label(line,lx,ly-(25+i*2.4)*font,lz,font,layer)
        # Hide old solar output only once new results have been created.
        for old in sc.doc.Layers:
            if not old.IsDeleted and old.Name!=run and (old.Name.startswith('Sun_') or old.Name.startswith('SunDaily_')):
                old.IsVisible=False; old.CommitChanges()
        rs.HideObjects(ids)
        if extra: rs.HideObjects(extra)
    finally:
        sc.doc.EndUndoRecord(record)
        rs.EnableRedraw(True); sc.doc.Views.Redraw()
    print('Created '+run)
    print('Direct sun {:.2f}-{:.2f} h; area-weighted mean {:.2f} h.'.format(min(totals),max(totals),mean))
    print('Original selected geometry hidden; Show restores it. Use Shaded display.')
    if clipped: print('WARNING: {} cells exceed legend maximum; rerun with a larger common maximum.'.format(clipped))


if __name__=='__main__':
    if not IN_RHINO: print('Run this file inside Rhino using RunPythonScript.')
    else:
        try: main()
        except Exception as exc:
            print('Sun analysis stopped: '+str(exc))
            rs.MessageBox(str(exc),0,'Sun analysis')
